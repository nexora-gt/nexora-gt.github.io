---
title: バックアップと鍵の管理
description: Nexora のバックアップ・復元、鍵ローテーション、アップグレード、リレーのバックアップ、監視のポイント。
---

## バックアップ対象

Nexora の状態は次の 4 つで構成されます。**データベースとデータディレクトリは必ず一緒に**取得してください。

1. **PostgreSQL** — メタデータ、権限、グラント、キュー、監査ログ、暗号化済み秘密鍵
2. **`data_dir/repos/`** — bare Git リポジトリ、隠し PR ref、フォークの alternates
3. **`data_dir/master.key`**（または `master_key_file`）— 鍵暗号化用のマスターキー / キーリング。暗号化データとは別の安全な場所に保管
4. **設定ファイル** — `external_url` やリレー設定を含む

`data_dir` には SSH ホスト鍵、LFS オブジェクト、一時バンドル用ディレクトリも含まれます。

### 整合性

サービス停止中に取得するか、ファイルシステムスナップショットを使って、Git refs と DB レコードの整合性を保ちます。

```bash
systemctl stop nexora

pg_dump -Fc -U nexora -d nexora_prod -f /backup/nexora-$(date +%F).dump
tar -C /var/lib -czf /backup/nexora-data-$(date +%F).tar.gz nexora

# master.key は暗号化データと別の場所にも保管
install -m 600 /var/lib/nexora/master.key /backup/nexora-master.key.bak

systemctl start nexora
```

Docker Compose の場合は、PostgreSQL コンテナで `pg_dump` を実行し、`nexora-data` ボリューム（`/var/lib/nexora`）をバックアップします。

## 復元

```bash
systemctl stop nexora

# 空のデータベースを作成してからリストア
pg_restore --clean --if-exists -U nexora -d nexora_prod /backup/nexora-YYYY-MM-DD.dump
tar -C /var/lib -xzf /backup/nexora-data-YYYY-MM-DD.tar.gz

# master.key を元の場所へ戻す（失われた場合）
install -m 600 /backup/nexora-master.key.bak /var/lib/nexora/master.key

systemctl start nexora
curl -fsS https://forge.example/healthz
```

復元後は `/.well-known/nexora`、clone / push、管理画面の配信キュー（`deliveries`）を確認してください。マイグレーションは起動時に自動適用されます。

> `master.key` を失うと、保存されているアクター鍵・インスタンス鍵・TOTP 秘密鍵を復号できなくなります。暗号文だけでは復旧できません。

## 鍵のローテーション

### マスターキー

- **オンラインローテーション（無停止）**

  ```http
  POST /api/v1/admin/keys/master/rotate
  ```

  インスタンス管理者が CSRF 付きで呼び出します。新しい主キーを生成し、旧キーを残したキーリングファイル（`NXK1` エンベロープ）を書き出して、保存済みの全アクター鍵・インスタンス鍵を再暗号化します。旧キーは復号互換のためキーリングに残ります。実行前に `master.key.bak-YYYYMMDD-HHMMSS` が作成されます。

- **オフラインローテーション（メンテナンス時間）**

  ```bash
  systemctl stop nexora
  nexora --config /etc/nexora/nexora.json --rotate-master-key
  systemctl start nexora
  ```

  全秘密鍵を再暗号化し、旧キーファイルのバックアップを作成してから単一キー形式で置き換えます。

いずれの場合も、`master.key`（キーリング）は引き続き最重要の秘密情報です。安全な場所に保管してください。

### アクター鍵

```http
POST /api/v1/user/keys/rotate
```

認証済みユーザーが実行します。新しい `key-N+1` を作成し、以前のキーを失効させます。以降のアクティビティは新しいキーで署名されます。

### インスタンス鍵

```http
POST /api/v1/admin/keys/instance/rotate
```

インスタンス管理者が実行します。新しいインスタンス署名鍵を作成し、古い鍵を失効させます。以降の配送・署名付きリクエストは新しい鍵を使います。ピアは `/.well-known/nexora` から新しい鍵を解決します。

### 鍵キャッシュの挙動

- リモートのインスタンス鍵・アクター鍵は 1 時間キャッシュされます
- 未知の鍵 ID は即座に discovery / actor ドキュメントを再取得します
- 期限切れのキャッシュも再取得され、広告された鍵 ID と一致する必要があります
- すでに配布された旧鍵の失効は、ピアのキャッシュ期間内で遅延して反映されます

### リレーのトークンローテーション

```bash
curl -sS -X POST https://relay.example/relay/v1/instances/rotate-token \
  -H "Authorization: Bearer <OLD_INSTANCE_TOKEN>" \
  -H "Content-Type: application/json" -d '{}'
```

新しいトークンを Nexora の `relay_token_file` に書き込みます（インラインの `relay_token` を使っている場合は設定更新と再起動）。古いトークンは即座に無効になります。

## アップグレード

1. 事前にバックアップを取得
2. Web UI をビルド（ネイティブの場合）または `docker compose up --build -d`
3. 再起動して `/healthz` を確認
4. ログにマイグレーションエラーがないか確認（マイグレーションは組み込みで起動時に自動適用）

```bash
# ネイティブ
cd web && npm ci --no-audit --no-fund && npm run build && cd ..
go build -trimpath -o bin/nexora ./cmd/nexora
sudo systemctl restart nexora
```

## 監視のポイント

- `GET /healthz` — DB 疎通を含む死活監視
- 管理画面 / API — `GET /api/v1/admin/stats`、`GET /api/v1/admin/deliveries`
- `deliveries` の `status = 'dead'`（デッドレター）を確認し、必要なら再試行
- `inbox_events` の `status = 'rejected'` やエラーを監視
- ディスク使用量（Git リポジトリ、LFS オブジェクト、一時バンドル）
- リレーは `/healthz` と `/admin` の CPU / RAM / ネットワーク / 参加サーバー一覧を確認
- プライベートキャッシュの期限切れイベントは管理者 API `POST /api/v1/admin/federation/cleanup` でも削除可能

## リレーのバックアップ

リレーの状態は `data_dir/instances.json` だけです（トークンは SHA-256 ハッシュで保存）。サービス停止中にファイルをコピーしてください。依存するデータベースはありません。

## 関連ページ

- [セキュリティ](/docs/security/)
- [設定リファレンス](/docs/configuration/)
- [トラブルシューティング](/docs/troubleshooting/)
