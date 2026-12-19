---
title: Docker Compose で動かす
description: Dockerfile と compose.yaml を使って Nexora と PostgreSQL を起動する方法、環境変数、ボリューム、更新手順。
---

`Nexora-Public` には、Web UI のビルドから Go バイナリの作成、PostgreSQL の起動までをまとめた `Dockerfile` と `compose.yaml` が含まれています。

## 起動

Nexora のソースディレクトリで:

```bash
docker compose up --build -d
```

起動状態とログ:

```bash
docker compose ps
docker compose logs -f nexora
```

`http://localhost:8080/healthz` が `{"status":"ok",...}` を返せば起動完了です。Web UI は `http://localhost:8080` を開きます。

## 停止・リセット

```bash
docker compose down           # コンテナを停止（データは保持）
docker compose down -v        # コンテナとボリュームを削除（DB・リポジトリ・master.key が消える）
```

> `docker compose down -v` はデータを完全に削除します。バックアップが必要な場合は実行しないでください。

## 環境変数

`compose.yaml` は次の環境変数でカスタマイズできます。`.env` ファイルに書くか、シェルで export してください。

| 変数 | 既定値 | 説明 |
|---|---|---|
| `NEXORA_EXTERNAL_URL` | `http://localhost:8080` | 公開オリジン。本番は HTTPS の公開 URL を指定 |
| `NEXORA_PORT` | `8080` | ホスト側の公開ポート |
| `POSTGRES_USER` | `nexora` | PostgreSQL ユーザー |
| `POSTGRES_PASSWORD` | `nexora` | PostgreSQL パスワード。**公開環境では必ず変更** |
| `POSTGRES_DB` | `nexora` | PostgreSQL データベース名 |
| `NEXORA_INSTANCE_NAME` | `Nexora` | インスタンス表示名 |
| `NEXORA_REGISTRATION_ENABLED` | `true` | 新規登録の可否。初期ユーザー作成後に `false` を推奨 |
| `NEXORA_TRUSTED_PROXIES` | `127.0.0.1/32,::1/128` | 信頼するリバースプロキシの IP / CIDR |
| `NEXORA_RELAY_URL` | 空 | 接続するリレーの URL（例: `https://relay.example`） |
| `NEXORA_RELAY_REGISTRATION_TOKEN` | 空 | リレー登録用の共有トークン |

公開環境向けの `.env` の例:

```dotenv
NEXORA_EXTERNAL_URL=https://forge.example
POSTGRES_PASSWORD=<strong-random-password>
NEXORA_REGISTRATION_ENABLED=false
NEXORA_TRUSTED_PROXIES=127.0.0.1/32,::1/128,172.16.0.0/12
```

> `NEXORA_TRUSTED_PROXIES` は、Cloudflare Tunnel やリバースプロキシがコンテナ外から接続してくる場合に必要です。Cloudflare Tunnel を使う場合は[Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)も参照してください。
>
> `POSTGRES_PASSWORD` に `@` や `:` などの URL 記号を含める場合は、`NEXORA_DATABASE_URL` 内でパーセントエンコードする必要があります。トラブルを避けるため、英数字のみの十分に長いパスワードを使うか、`NEXORA_DATABASE_URL` を明示的に設定してください。

## ボリュームとバックアップ

| ボリューム | 内容 |
|---|---|
| `nexora_nexora-data`（実際の名前はプロジェクト名に依存） | `/var/lib/nexora` — bare Git リポジトリ、`master.key`、SSH ホスト鍵、LFS オブジェクト |
| `nexora_pgdata` | PostgreSQL のデータ |

バックアップは `pg_dump` と `/var/lib/nexora` の両方を取得してください。手順は[バックアップと鍵の管理](/docs/operations/)にまとめています。

## 本番で使うときの構成

Docker Compose の Nexora は `0.0.0.0:8080` で待ち受けます。インターネットに直接 `8080` を公開せず、次のいずれかの背後に置いてください。

- Caddy / nginx などのリバースプロキシ（TLS 終端）
- Cloudflare Tunnel（`cloudflared` を別コンテナまたはホストで起動）

その場合、`NEXORA_EXTERNAL_URL` を公開 HTTPS URL にし、必要に応じて `NEXORA_PORT` を `127.0.0.1:8080:8080` のようにローカルバインドへ変更してください（Compose のポート設定を編集）。

### リレーに登録する

`NEXORA_RELAY_URL` と `NEXORA_RELAY_REGISTRATION_TOKEN` を設定して起動した後、コンテナ内で登録コマンドを実行します。

```bash
docker compose exec nexora nexora --register-relay
```

環境変数 `NEXORA_EXTERNAL_URL` とリレー設定はコンテナに渡っているため、`--config` なしで環境変数だけで動作します。登録後、`relay.token` は `data_dir`（`/var/lib/nexora/relay.token`）に保存されるので、コンテナを再起動するとリレー接続が有効になります。

> 確実に設定ファイルを使いたい場合は、設定 JSON をコンテナにマウントして `--config` を指定してください。

## 更新

```bash
git pull            # ソースを更新した場合
docker compose up --build -d
```

マイグレーションは起動時に自動適用されます。ダウングレードが必要な場合は事前にバックアップを取得してください。

## 次のページ

- [ネイティブに動かす](/docs/install-native/)
- [Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)
- [設定リファレンス](/docs/configuration/)
