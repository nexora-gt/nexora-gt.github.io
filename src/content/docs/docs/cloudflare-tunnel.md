---
title: Cloudflare Tunnel で公開する
description: Nexora 本体と Nexora Relay を cloudflared（Cloudflare Tunnel）の背後で安全に動かすための設定と注意点。
---

Nexora 本体と Nexora Relay は、どちらも **Cloudflare Tunnel（`cloudflared`）** の背後で動作するように設計されています。Cloudflare が TLS を終端し、`cloudflared` がローカルの HTTP オリジンへ転送します。

## 基本方針

- Nexora の `external_url` と リレーの `external_url` は、**公開 HTTPS オリジン**にします（例: `https://forge.example`, `https://relay.example`）。末尾スラッシュ・パスは付けません。
- オリジンの `listen_addr` は `127.0.0.1:8080` / `127.0.0.1:19090`（コンテナ内なら `0.0.0.0:...`）にします。
- `external_url` が単一の正本になります。Cookie の `Secure`、HSTS、WebAuthn の RP ID / origin、WebFinger、Actor/リポジトリ URI、clone URL、NP/1 の `@target-uri` / `@authority` 検証はすべて `external_url` を基準にします。**公開が HTTPS なのに `external_url` を `http://localhost` にしないでください。**

## Nexora 本体の場合

`cloudflared` の設定例（`Nexora-Public/configs/cloudflared.example.yml`）:

```yaml
tunnel: <TUNNEL-UUID>
credentials-file: /etc/cloudflared/<TUNNEL-UUID>.json
ingress:
  - hostname: forge.example
    service: http://127.0.0.1:8080
    originRequest:
      connectTimeout: 30s
      tcpKeepAlive: 30s
  - service: http_status:404
```

手順の例:

```bash
cloudflared tunnel login
cloudflared tunnel create nexora
cloudflared tunnel route dns nexora forge.example
cloudflared tunnel --config /etc/cloudflared/config.yml run nexora
```

Nexora 側の設定:

```json
{
  "external_url": "https://forge.example",
  "listen_addr": "127.0.0.1:8080",
  "data_dir": "/var/lib/nexora",
  "trusted_proxies": ["127.0.0.1/32", "::1/128"]
}
```

確認:

```bash
curl https://forge.example/healthz
curl https://forge.example/.well-known/nexora
```

## リレーの場合

`Nexora-relay-public/configs/cloudflared.example.yml`:

```yaml
tunnel: <TUNNEL-UUID>
credentials-file: /etc/cloudflared/<TUNNEL-UUID>.json
ingress:
  - hostname: relay.example
    service: http://127.0.0.1:19090
    originRequest:
      connectTimeout: 30s
      tcpKeepAlive: 30s
      keepAliveConnections: 100
  - service: http_status:404
```

リレー側の設定・環境変数:

```json
{
  "listen_addr": "127.0.0.1:19090",
  "external_url": "https://relay.example",
  "registration_token": "<shared-registration-secret>",
  "admin_token": "<strong-admin-token>",
  "trusted_proxies": ["127.0.0.1/32", "::1/128"]
}
```

Nexora インスタンスからは `relay_url` に `https://relay.example` を指定します。リレーの `/relay/v1/connect` は JSON の長いポーリングで、WebSocket は使いません。`long_poll_seconds` と `request_timeout_seconds` は最大 60 秒に制限されており、Cloudflare の約 100 秒タイムアウト（524）を避けます。`max_connect_bytes`（既定 16 MiB）で 1 回の `/connect` 応答サイズも抑えます。

確認:

```bash
curl https://relay.example/healthz
curl https://relay.example/relay/v1/status
```

## 実クライアント IP と `trusted_proxies`

Cloudflare Tunnel 経由では、ローカルから見た接続元は `cloudflared`（通常 `127.0.0.1`）になります。Nexora とリレーは、**直近の接続元が `trusted_proxies` に含まれる場合だけ**次の転送ヘッダーを信頼して実クライアント IP を解決します。

1. `CF-Connecting-IP`
2. `True-Client-IP`
3. `X-Forwarded-For`（右から左へ、信頼済みプロキシをスキップ）
4. `Forwarded`（`for=...`）
5. `X-Real-IP`

未信頼の接続元からの転送ヘッダーは無視されるため、直接公開されたオリジンが偽装ヘッダーを信じることはありません。解決した IP は次の用途に使われます。

- Nexora: API / 認証 / 連合のレート制限、セッションの IP、監査ログ
- リレー: 管理画面の参加サーバー一覧の **Last IP**（`lastClientIp`）

既定値は `127.0.0.1/32,::1/128` です。`cloudflared` を Docker で動かし、ホストへブリッジネットワーク経由で接続する場合は、そのサブネットを追加してください。

```json
"trusted_proxies": ["127.0.0.1/32", "::1/128", "172.16.0.0/12"]
```

環境変数で上書きする場合:

```bash
NEXORA_TRUSTED_PROXIES='127.0.0.1/32,::1/128,172.16.0.0/12'
NEXORA_RELAY_TRUSTED_PROXIES='127.0.0.1/32,::1/128,172.16.0.0/12'
```

空文字を設定すると、転送ヘッダーを一切信頼しません。Cloudflare Tunnel ではなく、プロキシ済み DNS で Cloudflare からオリジンへ直接接続する構成では、Cloudflare の公開エッジ IP レンジを `trusted_proxies` に追加してください。

## Cloudflare 側の設定チェックリスト

- **Bot 対策・チャレンジを機械向けパスに適用しない**
  - Browser Integrity Check、Bot Fight Mode、Super Bot Fight Mode、Managed Challenge、JS Challenge を次のパスに適用しないでください:
    `/federation/*`, `/.well-known/*`, `/*.git/*`, `/healthz`, `/relay/*`, `/admin*`
  - Nexora 同士の連合、Git クライアント、リレーのインスタンス接続、管理画面の `fetch` はブラウザ操作ではないため、チャレンジを解けません。WAF のレート制限や Cloudflare Access を代わりに使ってください。
- **署名ヘッダーを書き換えない**
  - NP/1 は `Signature-Input`, `Signature`, `Content-Digest`, `Date`, `Nexora-Nonce`, `Nexora-Actor-Signature` を署名対象に含みます。
  - Transform Rules でこれらを追加・削除・書き換えたり、署名対象パスの URL / クエリを正規化・書き換えたりしないでください。
- **キャッシュをバイパスする**
  - Nexora は `/api/`, `/federation/`, `/.well-known/`, `/healthz`, `/nodeinfo/`, Git Smart HTTP, Git LFS に `Cache-Control: no-store` を付けています。
  - リレーは全応答に `Cache-Control: no-store` を付けています。
  - Cloudflare のキャッシュルールでも `/api/*`, `/federation/*`, `/.well-known/*`, `*.git/*`, `/relay/*`, `/admin*` をバイパスしてください。`/assets/*` のハッシュ付き静的ファイルはキャッシュして構いません。
- **タイムアウト**
  - Cloudflare は約 100 秒応答がないと `524` を返します。リレーの長いポーリング / トンネルリクエストは最大 60 秒です。
  - Git Smart HTTP と LFS はストリーミングで転送されます。Nexora の HTTP サーバーには Git/LFS 向けの固定応答タイムアウトを設けていません。
- **アップロードサイズ**
  - Cloudflare の HTTP プロキシにはプランごとのリクエストボディ上限があります（Free / Pro では一般に 100 MB）。
  - Nexora の Git push 上限は 128 MiB、リリースアセットは 100 MB、LFS オブジェクトは 2 GiB です。Cloudflare の上限を超えるサイズはエッジで拒否されるため、上限内に収めるか、プロキシを通らない経路を使ってください。
  - リレーのトンネル JSON は base64 で約 33% 大きくなります。リレーの本文上限は 32 MiB なので通常はエッジ上限内ですが、プランを確認してください。
- **Passkeys**
  - WebAuthn の RP ID と origin は `external_url` のホストから決まります。ブラウザでアクセスする HTTPS ホスト名と `external_url` を完全に一致させてください（パスなし、ポートなしの標準 HTTPS）。
- **SSH**
  - Cloudflare の HTTP イングレスは Git-over-SSH を運びません。SSH は `ssh_listen_addr` で別途公開するか、別の Cloudflare Tunnel TCP / `ssh://` イングレスと `cloudflared access ssh` を使ってください。
- **管理画面**
  - リレーの `/admin` は `admin_token` に加えて Cloudflare Access で保護するか、管理用ホスト名を別のイングレスルールに分離することを推奨します。

## トラブルシューティング

- `524` が出る: リレーの `long_poll_seconds` / `request_timeout_seconds` が 60 以下になっているか、オリジンが応答しているか確認してください。
- 全利用者が同じレート制限にかかる / セッション IP が `127.0.0.1` になる: `trusted_proxies` に `cloudflared` の接続元（ローカルなら `127.0.0.1/32`、Docker ならブリッジ CIDR）が入っているか確認してください。
- 連合リクエストだけ `401` / チャレンジされる: Cloudflare の Bot 対策・WAF カスタムルールを `/federation/*` と `/.well-known/*` でスキップしてください。
- Passkey が失敗する: ブラウザの URL と `external_url` が一致しているか、`https://` になっているか確認してください。
