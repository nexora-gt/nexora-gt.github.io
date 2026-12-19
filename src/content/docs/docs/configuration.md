---
title: 設定リファレンス
description: Nexora 本体と Nexora Relay の設定ファイル項目・環境変数・既定値。
---

## Nexora 本体

設定は JSON ファイル（`--config`）と環境変数（`NEXORA_*`）で指定します。環境変数はファイルより優先されます。設定ファイルなしで環境変数だけでも起動できます。

### 設定例

```json
{
  "external_url": "https://forge.example",
  "listen_addr": "127.0.0.1:8080",
  "database_url": "postgres://nexora:CHANGE_ME@127.0.0.1:5432/nexora_dev?sslmode=disable",
  "data_dir": "/var/lib/nexora",
  "instance_name": "My Nexora",
  "registration_enabled": false,
  "session_ttl_hours": 168,
  "max_body_bytes": 1048576,
  "private_cache_ttl_hours": 24,
  "rate_limit_backend": "memory",
  "trusted_proxies": ["127.0.0.1/32", "::1/128"],
  "relay_url": "https://relay.example",
  "relay_token_file": "/var/lib/nexora/relay.token",
  "federation_allow_private_networks": false
}
```

### 基本設定

| キー | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `external_url` | `NEXORA_EXTERNAL_URL` | `http://localhost:8080` | 公開オリジン（パスなし）。本番は HTTPS。Actor/リポジトリ URI・鍵 ID・WebAuthn RP ID の基準 |
| `listen_addr` | `NEXORA_LISTEN_ADDR` | `127.0.0.1:8080` | HTTP の待ち受けアドレス |
| `database_url` | `NEXORA_DATABASE_URL` | `postgres://nexora:nexora@localhost:5432/nexora_dev?sslmode=disable` | PostgreSQL 接続文字列 |
| `data_dir` | `NEXORA_DATA_DIR` | `data` | Git リポジトリ、`master.key`、SSH 鍵、LFS オブジェクトの保存先 |
| `master_key_file` | `NEXORA_MASTER_KEY_FILE` | `<data_dir>/master.key` | 秘密鍵暗号化用のマスターキー / キーリング |
| `instance_name` | `NEXORA_INSTANCE_NAME` | `Nexora` | インスタンス表示名 |
| `registration_enabled` | `NEXORA_REGISTRATION_ENABLED` | `true` | 新規登録の可否。初期ユーザー作成後に `false` を推奨 |
| `session_cookie_name` | `NEXORA_SESSION_COOKIE_NAME` | `nexora_session` | セッション Cookie 名 |
| `session_ttl_hours` | `NEXORA_SESSION_TTL_HOURS` | `168`（7日） | セッション有効期間 |
| `max_body_bytes` | `NEXORA_MAX_BODY_BYTES` | `1048576`（1 MiB） | API / 連合リクエスト本文の上限 |
| `trusted_proxies` | `NEXORA_TRUSTED_PROXIES` | `["127.0.0.1/32","::1/128"]` | 信頼するプロキシの IP / CIDR 配列。空にすると転送ヘッダーを信頼しない |
| `private_cache_ttl_hours` | `NEXORA_PRIVATE_CACHE_TTL_HOURS` | `24` | プライベートイベントキャッシュの保持時間 |
| `federation_allow_private_networks` | `NEXORA_FEDERATION_ALLOW_PRIVATE_NETWORKS` | `false` | 開発・テスト専用。本番では必ず `false` |

### レート制限

| キー | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `api_rate_limit_per_minute` | `NEXORA_API_RATE_LIMIT_PER_MINUTE` | `600` | `/api/` の Per-IP 上限。`0` で無効 |
| `auth_rate_limit_per_minute` | `NEXORA_AUTH_RATE_LIMIT_PER_MINUTE` | `30` | ログイン / 登録の Per-IP 上限 |
| `federation_rate_limit_per_minute` | `NEXORA_FEDERATION_RATE_LIMIT_PER_MINUTE` | `300` | `/federation/` の Per-IP 上限 |
| `rate_limit_backend` | `NEXORA_RATE_LIMIT_BACKEND` | `memory` | `memory`（プロセス単位）または `postgres`（複数プロセスで共有） |

### SSH Git

| キー | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `ssh_listen_addr` | `NEXORA_SSH_LISTEN_ADDR` | `127.0.0.1:2222` | SSH 待ち受け。空文字で無効 |
| `ssh_host_key_file` | `NEXORA_SSH_HOST_KEY_FILE` | `<data_dir>/ssh_host_ed25519_key` | SSH ホスト鍵。初回起動時に生成 |

### メール・パスワードリセット

| キー | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `smtp_host` | `NEXORA_SMTP_HOST` | 空 | 送信 SMTP ホスト |
| `smtp_port` | `NEXORA_SMTP_PORT` | `587` | SMTP ポート（STARTTLS 対応時は自動で使用） |
| `smtp_username` | `NEXORA_SMTP_USERNAME` | 空 | SMTP ユーザー名 |
| `smtp_password` | `NEXORA_SMTP_PASSWORD` | 空 | SMTP パスワード |
| `smtp_from` | `NEXORA_SMTP_FROM` | `noreply@<domain>` | 送信元アドレス |
| `password_reset_ttl_minutes` | `NEXORA_PASSWORD_RESET_TTL_MINUTES` | `60` | パスワードリセットリンクの有効期限 |
| `password_reset_return_token` | `NEXORA_PASSWORD_RESET_RETURN_TOKEN` | `false` | 開発 / テスト専用。本番では無効のままにする |
| `email_notifications_enabled` | `NEXORA_EMAIL_NOTIFICATIONS_ENABLED` | `false` | メール通知の有効化 |

### リレー設定

| キー | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `relay_url` | `NEXORA_RELAY_URL` | 空 | 接続するリレーの URL（`http(s)://host[:port]`） |
| `relay_token` | `NEXORA_RELAY_TOKEN` | 空 | インラインのインスタンストークン（`relay_token_file` 推奨） |
| `relay_token_file` | `NEXORA_RELAY_TOKEN_FILE` | `<data_dir>/relay.token` | `--register-relay` が保存するトークンファイル（`0600`） |
| `relay_registration_token` | `NEXORA_RELAY_REGISTRATION_TOKEN` | 空 | `--register-relay` で使うリレー登録用の共有トークン |

## Nexora Relay

設定は JSON ファイル（`--config`）と環境変数（`NEXORA_RELAY_*`）で指定します。詳細な説明は[リレーサーバーを建てる](/docs/relay/)にもあります。

| キー | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `listen_addr` | `NEXORA_RELAY_LISTEN_ADDR` | `127.0.0.1:19090` | 待ち受けアドレス |
| `external_url` | `NEXORA_RELAY_EXTERNAL_URL` | `http://localhost:19090` | 公開 URL（本番は `https://`） |
| `data_dir` | `NEXORA_RELAY_DATA_DIR` | `data` | `instances.json` の保存先 |
| `registration_token` | `NEXORA_RELAY_REGISTRATION_TOKEN` | 空 | インスタンス登録を許可する共有トークン |
| `admin_token` | `NEXORA_RELAY_ADMIN_TOKEN` | 空 | 管理画面 / 管理 API の Bearer トークン |
| `long_poll_seconds` | `NEXORA_RELAY_LONG_POLL_SECONDS` | `25` | 長いポーリング最大待機秒（上限 60） |
| `request_timeout_seconds` | `NEXORA_RELAY_REQUEST_TIMEOUT_SECONDS` | `20` | トンネルリクエスト応答待ち秒数（上限 60） |
| `request_ttl_seconds` | `NEXORA_RELAY_REQUEST_TTL_SECONDS` | `request_timeout_seconds + 30` | 未配送リクエストの寿命 |
| `max_body_bytes` | `NEXORA_RELAY_MAX_BODY_BYTES` | `33554432` | リクエスト本文上限（base64 前） |
| `max_response_bytes` | `NEXORA_RELAY_MAX_RESPONSE_BYTES` | `33554432` | 応答本文上限 |
| `max_pending_requests` | `NEXORA_RELAY_MAX_PENDING_REQUESTS` | `10000` | 保留リクエストの上限 |
| `max_connect_bytes` | `NEXORA_RELAY_MAX_CONNECT_BYTES` | `16777216` | 1 回の `/connect` 応答に含める base64 本文のソフト上限 |
| `trusted_proxies` | `NEXORA_RELAY_TRUSTED_PROXIES` | `["127.0.0.1/32","::1/128"]` | 信頼するプロキシの IP / CIDR |

> `trusted_proxies` は JSON では配列、環境変数ではカンマ区切りの IP / CIDR 文字列で指定します。空文字（または空配列）で無効になります。
