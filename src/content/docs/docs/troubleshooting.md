---
title: トラブルシューティング
description: Nexora とリレーの起動・接続・連合・Cloudflare Tunnel で問題が起きたときの確認手順。
---

## 起動しない

### `connect database` エラー

- PostgreSQL が起動しているか確認します（`pg_isready` など）
- `NEXORA_DATABASE_URL` のホスト・ポート・ユーザー・パスワード・DB 名を確認します
- データベースが存在しない場合は作成します。

```bash
psql -U postgres -c "CREATE USER nexora WITH PASSWORD 'nexora' CREATEDB;"
psql -U postgres -c "CREATE DATABASE nexora_dev OWNER nexora;"
```

### `git-http-backend not found`

Git の実行パスに `git-http-backend` が必要です。

```bash
git --exec-path
ls "$(git --exec-path)" | grep git-http-backend
```

Git が未インストール、または `git-http-backend` を含まないパッケージの場合は Git を入れ直してください。

### Web UI に「The web UI has not been built yet」と出る

フロントエンドのビルド成果物が埋め込まれていません。

```bash
cd web
npm ci --no-audit --no-fund
npm run build
cd ..
go build -trimpath -o bin/nexora ./cmd/nexora
```

Docker の場合は `docker compose up --build -d` で再ビルドします。ネイティブのクイックスタートスクリプトは自動でビルドします。

### ポートが使用中

`listen_addr`（既定 `127.0.0.1:8080`）や `NEXORA_PORT` を変更します。リレーは `listen_addr` / `NEXORA_RELAY_PORT`（既定 `19090`）です。

## Git 操作

### clone / push で認証に失敗する

- Personal Access Token を作成し、スコープに **`git`** が含まれているか確認します
- HTTPS の URL は `http://<username>:<token>@host/owner/repo.git` の形式です
- プライベートリポジトリは未認証アクセスに対して `WWW-Authenticate: Basic` を返します。`git credential` などに古い認証情報が残っていないか確認してください
- アーカイブされたリポジトリは読み取り専用です

### SSH でつながらない

- `ssh_listen_addr`（既定 `127.0.0.1:2222`）が有効で、外部から到達可能か確認します
- 公開鍵が **Settings → SSH keys** に登録されているか確認します
- ホスト鍵フィンガープリントを確認する場合は `ssh_host_key_file` を参照します
- Cloudflare の HTTP イングレスでは SSH は通りません。別ポートまたは TCP/SSH 用の別イングレスを使ってください

### `git lfs` で実体ではなくポインタが取得される

クローン先で LFS が有効になっていない可能性があります。

```bash
git lfs install --local
git lfs pull
```

## 連合（NP/1）

### 署名検証に失敗する / 401 になる

- 送信側と受信側で時刻が大きくずれていないか確認します（許容は ±5 分）
- 受信側の `external_url` が公開 URL と一致しているか確認します。NP/1 は `external_url` を基準に `@target-uri` / `@authority` を再構築します
- プロキシや Cloudflare の Transform Rules が `Signature-Input`, `Signature`, `Content-Digest`, `Date`, `Nexora-Nonce`, `Nexora-Actor-Signature` を書き換えていないか確認します
- `/.well-known/nexora` が外部から到達できるか、`instance.origin` が送信側の想定するオリジンと一致するか確認します

### 連合リクエストが届かない

- 本番では HTTPS が必要です（`federation_allow_private_networks: false` のとき HTTP やプライベート IP 宛ては拒否されます）
- DNS が公開インスタンスの HTTPS オリジンを解決できるか確認します
- インスタンスブロック（`GET /api/v1/admin/instance-blocks`）に入っていないか確認します
- デッドレターや配信履歴を管理画面 / `GET /api/v1/admin/deliveries` で確認します
- Cloudflare の Bot 対策・Managed Challenge が `/federation/*` や `/.well-known/*` をブロックしていないか確認します

### プライベートリポジトリのイベントが見えない

- 対象 Actor に有効な `read` / `write` グラントがあるか確認します
- グラントの有効期限が切れていないか確認します
- `private_cache_ttl_hours` を過ぎたイベントはキャッシュから削除されます
- 一度 clone されたデータは剥奪後も回収できない点に注意してください

## リレー

### `target_not_registered`

- ターゲットインスタンスがリレーに登録されているか、`/admin` の参加サーバー一覧で確認します
- 登録した `origin` と、送信側が指定する `target` が完全に一致しているか確認します（`https://host`、末尾スラッシュなし）

### `target_timeout`

- ターゲットインスタンスが起動しており、リレーへ `/relay/v1/connect` を張れているか確認します
- Nexora のログに `relay connect failed` が出ていないか確認します
- リレーとインスタンス間のトークンが一致しているか、ローテーション後にトークンファイルを更新したか確認します

### 管理画面で `admin_not_configured` / 401

- リレーの設定（`admin_token` / `NEXORA_RELAY_ADMIN_TOKEN`）を設定して再起動したか確認します
- 管理画面では `admin_token` を入力します。API は `Authorization: Bearer <admin_token>` が必要です

### インスタンス登録が 403 / 409 になる

- 403 `invalid_registration_token`: `registration_token` と `relay_registration_token` が一致しているか確認します
- 409 `origin_already_registered`: すでに同じ origin が登録されています。既存トークンで `rotate-token` を実行するか、リレーの `instances.json` を確認します

## Cloudflare Tunnel

### 524 タイムアウト

Cloudflare は約 100 秒応答がないと `524` を返します。リレーの `long_poll_seconds` / `request_timeout_seconds` は最大 60 秒に制限されています。オリジンが実際に応答しているか、Nexora のログと `/healthz` を確認してください。

### 413 リクエストが大きすぎる

Cloudflare のプラン上限（Free / Pro は一般に 100 MB）を超えています。Git push・リリースアセット・LFS オブジェクトのサイズを上限内に収めるか、プロキシを通らない経路を使ってください。

### 実クライアント IP が `127.0.0.1` になる / レート制限が全員共通になる

`trusted_proxies` に `cloudflared` の接続元が含まれているか確認します。

- 同じホストで動かしている場合: `127.0.0.1/32`, `::1/128`（既定）
- Docker などブリッジ経由の場合: そのブリッジの CIDR（例: `172.16.0.0/12`）を追加

### Passkey の登録・ログインが失敗する

- ブラウザで開いている URL の origin と `external_url` が完全に一致しているか確認します
- `https://` の公開ホスト名（パスなし、非標準ポートなし）にしているか確認します

## ログと確認コマンド

```bash
# Nexora
curl -fsS http://127.0.0.1:8080/healthz
curl -fsS http://127.0.0.1:8080/.well-known/nexora
journalctl -u nexora -f

# リレー
curl -fsS http://127.0.0.1:19090/healthz
curl -fsS http://127.0.0.1:19090/relay/v1/status
```

解決しない場合は、再現手順とログ（秘密情報を含まない範囲）を添えて issue で報告してください。
