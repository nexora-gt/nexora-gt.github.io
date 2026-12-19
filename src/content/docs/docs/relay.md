---
title: リレーサーバーを建てる
description: Nexora Relay（np-relay/1）の起動、設定、Nexora インスタンスの登録、トークンローテーション、管理ダッシュボード、Cloudflare Tunnel での公開。
---

**公式リレー:** [https://nexora-relay.studio-nosa.live/](https://nexora-relay.studio-nosa.live/)

**Nexora Relay**（`Nexora-relay-public`、プロトコル `np-relay/1`）は、公開ポートを持たない Nexora インスタンス同士を接続するための軽量な中継サーバーです。各インスタンスはリレーへ外向きに長いポーリング接続を張り、元の HTTP リクエスト（メソッド・パス・ヘッダー・本文）をトンネルで交換します。

> リレーは**信頼しないトランスポート**です。NP/1 のインスタンス署名・アクター署名・リプレイ防止・ローカル認可は、受信側の Nexora インスタンスが直接連合と同じように検証します。リレー事業者は転送中のヘッダーと本文（プライベートリポジトリのイベントを含む）を読めるため、プライベートリポジトリには信頼できるリレー（または自前のリレー）を使ってください。

## 起動する

### ネイティブ実行

Go 1.27 以上が必要です。PostgreSQL は不要です。

```bash
cd Nexora-relay-public

# クイックスタートスクリプト（推奨）
./scripts/quickstart.sh

# または直接実行
go run ./cmd/nexora-relay --config configs/relay.example.json
```

Windows PowerShell:

```powershell
cd Nexora-relay-public
.\scripts\quickstart.ps1
```

スクリプトは `bin/nexora-relay`（Windows は `bin/nexora-relay.exe`）をビルドして起動します。`--build-only` / `-BuildOnly` でビルドのみも可能です。設定ファイルは `configs/relay.local.json` があればそれを使い、なければ `configs/relay.example.json` を使います（`NEXORA_RELAY_CONFIG` で明示指定も可能）。

### Docker

```bash
cd Nexora-relay-public
docker compose up --build -d
```

環境変数:

| 変数 | 既定値 | 説明 |
|---|---|---|
| `NEXORA_RELAY_PORT` | `19090` | ホスト側のポート |
| `NEXORA_RELAY_EXTERNAL_URL` | `http://localhost:19090` | 公開リレー URL（インスタンスへ返す値） |
| `NEXORA_RELAY_REGISTRATION_TOKEN` | 空 | インスタンス登録用の共有トークン |
| `NEXORA_RELAY_ADMIN_TOKEN` | 空 | 管理画面・管理 API 用の Bearer トークン |
| `NEXORA_RELAY_TRUSTED_PROXIES` | `127.0.0.1/32,::1/128` | 信頼するリバースプロキシの IP / CIDR |

データはボリューム `relay-data`（`/var/lib/nexora-relay/instances.json`）に保存されます。

### 動作確認

```bash
curl http://localhost:19090/healthz
curl http://localhost:19090/relay/v1/status
```

`/healthz` が `{"status":"ok",...}` を返せば起動完了です。

## 設定ファイル

`configs/relay.example.json` の全項目:

```json
{
  "listen_addr": "127.0.0.1:19090",
  "external_url": "http://localhost:19090",
  "data_dir": "data",
  "registration_token": "",
  "admin_token": "",
  "long_poll_seconds": 25,
  "request_timeout_seconds": 20,
  "request_ttl_seconds": 120,
  "max_body_bytes": 33554432,
  "max_response_bytes": 33554432,
  "max_pending_requests": 10000,
  "max_connect_bytes": 16777216,
  "trusted_proxies": ["127.0.0.1/32", "::1/128"]
}
```

| 設定 | 環境変数 | 既定値 | 説明 |
|---|---|---|---|
| `listen_addr` | `NEXORA_RELAY_LISTEN_ADDR` | `127.0.0.1:19090` | 待ち受けアドレス |
| `external_url` | `NEXORA_RELAY_EXTERNAL_URL` | `http://localhost:19090` | 公開 URL。本番は `https://relay.example` |
| `data_dir` | `NEXORA_RELAY_DATA_DIR` | `data` | `instances.json` の保存先 |
| `registration_token` | `NEXORA_RELAY_REGISTRATION_TOKEN` | 空 | 登録を許可する共有トークン。空だと誰でも登録可能 |
| `admin_token` | `NEXORA_RELAY_ADMIN_TOKEN` | 空 | `/admin` と `/relay/v1/admin/overview` の認証トークン。空だと管理 API は 503 |
| `long_poll_seconds` | `NEXORA_RELAY_LONG_POLL_SECONDS` | `25` | 長いポーリングの最大待機秒。上限 60 |
| `request_timeout_seconds` | `NEXORA_RELAY_REQUEST_TIMEOUT_SECONDS` | `20` | トンネルリクエストの応答待ち最大秒。上限 60 |
| `request_ttl_seconds` | `NEXORA_RELAY_REQUEST_TTL_SECONDS` | `request_timeout_seconds + 30` | 未配送リクエストの寿命 |
| `max_body_bytes` | `NEXORA_RELAY_MAX_BODY_BYTES` | `33554432` | リクエスト本文の上限（base64 前） |
| `max_response_bytes` | `NEXORA_RELAY_MAX_RESPONSE_BYTES` | `33554432` | ターゲット応答本文の上限 |
| `max_pending_requests` | `NEXORA_RELAY_MAX_PENDING_REQUESTS` | `10000` | 保留リクエストの全体上限 |
| `max_connect_bytes` | `NEXORA_RELAY_MAX_CONNECT_BYTES` | `16777216` | 1 回の `/connect` 応答に含める base64 本文のソフト上限（最低 1 件は返す） |
| `trusted_proxies` | `NEXORA_RELAY_TRUSTED_PROXIES` | `127.0.0.1/32,::1/128` | 転送ヘッダーを信頼するプロキシの IP / CIDR |

環境変数は設定ファイルより優先されます。`external_url` は末尾スラッシュなし、パスなしで指定してください。

### 公開リレーの必須設定

インターネットに公開するリレーでは、最低限次を設定します。

- `external_url`: 公開 HTTPS URL（例: `https://relay.example`）
- `registration_token`: 推測されない共有トークン（未設定だと誰でもインスタンス登録可能）
- `admin_token`: 推測されないトークン（管理画面を有効化）
- `trusted_proxies`: Cloudflare Tunnel / リバースプロキシのアドレスに合わせて調整

TLS 終端は Caddy / nginx / Cloudflare Tunnel などで行います。[Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)も参照してください。

## Nexora インスタンスをリレーに登録する

### 1. リレーを起動する

上記の手順でリレーを起動し、`https://relay.example`（ローカルなら `http://localhost:19090`）で到達できるようにします。

### 2. Nexora 側にリレー設定を書く

`Nexora` の設定ファイルに次を追加します。

```json
{
  "relay_url": "https://relay.example",
  "relay_registration_token": "shared-registration-secret",
  "relay_token_file": "/var/lib/nexora/relay.token"
}
```

`relay_token_file` を省略した場合は `<data_dir>/relay.token` が使われます。

### 3. 登録コマンドを実行する

```bash
nexora --config /etc/nexora/nexora.json --register-relay
```

成功すると、リレーが返したインスタンストークンが `relay_token_file` に保存されます（権限モード `0600`）。トークンは**一度しか表示されません**。

Docker Compose の場合は、`NEXORA_RELAY_URL` と `NEXORA_RELAY_REGISTRATION_TOKEN` を設定したうえで:

```bash
docker compose exec nexora nexora --register-relay
docker compose restart nexora
```

### 4. 再起動して確認する

管理画面（**Instance administration → Relay** / `GET /api/v1/admin/relay`）からも設定できます。リレー URL と登録トークンを入力して「登録して接続」を押すと、インスタンス登録・トークンの暗号化保存・即時接続が行われます。既存のインスタンストークンを設定する、トークンをローテーションする、リレー接続を解除する操作にも対応しています。設定は DB（`instance_relay_settings`）に保存され、再起動後も維持されます。

Nexora を再起動すると、バックグラウンドでリレーの `/relay/v1/connect` を長いポーリングし始めます。

- `GET /api/v1/instance` の `relayUrl` / `relayEnabled`
- Web UI の Federation ページ
- リレーの管理画面 `/admin` の参加サーバー一覧

### トークンローテーション

インスタンストークンをローテーションするには、既存のトークンで API を呼びます。

```bash
curl -sS -X POST https://relay.example/relay/v1/instances/rotate-token \
  -H "Authorization: Bearer <OLD_INSTANCE_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{}'
```

応答に新しい `token` が含まれます。古いトークンは即座に無効になります。Nexora 側の `relay_token`（インライン）を更新するか、`relay_token_file` を新しいトークンで上書きしてください（ファイルはリクエストごとに読み直されます）。

## 管理ダッシュボード

`admin_token` を設定すると、リレーの管理ページが使えます。

- URL: `https://relay.example/admin`（ローカル: `http://localhost:19090/admin`）
- ログイン: `admin_token` を入力。トークンはブラウザの `sessionStorage` にのみ保存され、`Authorization: Bearer <admin_token>` として送信されます
- 表示内容:
  - CPU 負荷（システム使用率、リレープロセス使用率、コア数、goroutine 数）
  - RAM 負荷（使用量 / 合計 / 使用率、Go ヒープ）
  - ネットワーク送受信量（累計と毎秒レート）
  - トンネル統計（総リクエスト数、プロキシ成功数、タイムアウト数、応答受信数）
  - 参加サーバー一覧（オンライン状態、origin、名前、保留中リクエスト数、Last IP、最終接続時刻、登録日時、無効化状態）
- 各サーバー行の **Disable / Enable** でインスタンスを一時停止・再開できます。無効化中のトークンは `403 instance_disabled`、宛先指定は `403 target_disabled` になります。**Remove** は登録を削除してトークンを即時失効させます。
- 対応 API: `GET /relay/v1/admin/overview`、`PATCH /relay/v1/admin/instances/{id}`（`{"disabled":true|false}`）、`DELETE /relay/v1/admin/instances/{id}`。
- 2 秒ごとに自動更新

`admin_token` が未設定の場合、`/relay/v1/admin/overview` は `503 admin_not_configured` を返します。

> 公開リレーでは、`admin_token` に加えて **Cloudflare Access** などで `/admin*` を保護するか、管理用ホスト名を別経路に分離することを推奨します。

## プロトコル（np-relay/1）概要

すべて JSON over HTTP/HTTPS です。インスタンス用エンドポイントは `Authorization: Bearer <instance-token>` が必要です。

| Method | Path | 認証 | 用途 |
|---|---|---|---|
| `GET` | `/healthz` | なし | 死活監視 |
| `GET` | `/relay/v1/status` | なし | バージョン、参加数、保留数、上限 |
| `POST` | `/relay/v1/instances/register` | 登録トークン | `{origin, name, registration_token}` を登録し、インスタンストークンを返す |
| `POST` | `/relay/v1/instances/rotate-token` | インスタンストークン | トークンローテーション |
| `POST` | `/relay/v1/tunnel/request` | 送信側トークン | 登録済みターゲットへ HTTP リクエストを転送し応答を待つ |
| `POST` | `/relay/v1/connect` | 受信側トークン | 自分宛てのリクエストを長いポーリングで受け取る |
| `POST` | `/relay/v1/tunnel/response` | 受信側トークン | ターゲットが処理した HTTP 応答を返す |
| `GET` | `/relay/v1/admin/overview` | `admin_token` | テレメトリ・トンネル統計・インスタンス一覧 |
| `PATCH` | `/relay/v1/admin/instances/{id}` | `admin_token` | インスタンスの無効化 / 有効化 |
| `DELETE` | `/relay/v1/admin/instances/{id}` | `admin_token` | インスタンスの削除（トークン失効） |

### セキュリティ境界

- **真正性と認可はエンドツーエンド** — リレーは NP/1 リクエストを署名・書き換えしません。送信側インスタンスが署名し、受信側インスタンスが直接連合と同じように検証します。
- **パスの制限** — トンネル経由で受け入れられるのは `/federation/v1/inbox` への POST、`/federation/v1/git/bundles` への GET、公開ドキュメントの GET などに限られ、ローカルの `/api/` には到達できません。
- **秘密情報** — パスワードやセッショントークンはリレーに送られません。ただし転送される NP/1 ペイロード自体はリレー事業者から見えるため、信頼境界に注意してください。
- **リプレイと冪等性** — NP/1 の nonce、時刻ウィンドウ、イベント ID、inbox の重複排除は受信側 Nexora が引き続き強制します。

## バックアップ

リレーの状態は `data_dir/instances.json` のみです。登録インスタンスのトークンハッシュとメタデータが含まれます。ファイル権限は `0600` です。バックアップ/復元はこのファイルをコピーするだけです（サービス停止中に実施してください）。

## 次のページ

- [Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)
- [設定リファレンス](/docs/configuration/)
- [トラブルシューティング](/docs/troubleshooting/)
