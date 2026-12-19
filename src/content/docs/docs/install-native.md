---
title: ネイティブに動かす
description: Go・Node.js・Git・PostgreSQL を使って Nexora を直接ビルドし、systemd やリバースプロキシの背後で動かす手順。
---

Docker を使わずに、Nexora を直接ビルドして動かす手順です。

## 必要なもの

- **Go 1.27 以上**
- **Node.js 24 以上 / npm**
- **Git 2.55 以上**（`git --exec-path` に `git-http-backend` があること）
- **PostgreSQL 18 以上**（接続先 DB が必要）
- ビルド用の C コンパイラは不要（純 Go + フロントエンドビルド）

## 1. ソースを取得してビルドする

`Nexora-Public` のディレクトリで:

```bash
# Web UI
cd web
npm ci --no-audit --no-fund
npm run build
cd ..

# Go バイナリ
mkdir -p bin
go build -trimpath -o bin/nexora ./cmd/nexora
```

Windows の場合は出力を `bin/nexora.exe` にしてください。`scripts/quickstart.sh` / `scripts/quickstart.ps1` を使うと、このビルドと起動をまとめて実行できます。

```bash
./scripts/quickstart.sh --build-only
```

```powershell
.\scripts\quickstart.ps1 -BuildOnly
```

## 2. PostgreSQL を準備する

既存の PostgreSQL にユーザーとデータベースを作成します。

```bash
psql -U postgres -c "CREATE USER nexora WITH PASSWORD 'nexora' CREATEDB;"
psql -U postgres -c "CREATE DATABASE nexora_dev OWNER nexora;"
```

- 本番では推測されないパスワードに変更してください。
- `NEXORA_DATABASE_URL` で接続文字列を指定します。既定値は `postgres://nexora:nexora@127.0.0.1:5432/nexora_dev?sslmode=disable` です。

## 3. 設定ファイルを作る

最小構成の例（`configs/nexora.local.json`）:

```json
{
  "external_url": "https://forge.example",
  "listen_addr": "127.0.0.1:8080",
  "database_url": "postgres://nexora:<password>@127.0.0.1:5432/nexora_dev?sslmode=disable",
  "data_dir": "/var/lib/nexora",
  "instance_name": "My Nexora",
  "registration_enabled": true,
  "trusted_proxies": ["127.0.0.1/32", "::1/128"]
}
```

- `external_url` は**公開 HTTPS オリジン**（パスなし）にします。Actor URI や鍵 ID の基準になるため、後から変更しないでください。
- `data_dir` には Git リポジトリ、`master.key`、SSH ホスト鍵、LFS オブジェクトが保存されます。永続化される場所を指定してください。
- すべての設定項目は[設定リファレンス](/docs/configuration/)を参照してください。環境変数（`NEXORA_*`）でファイルの値を上書きできます。

## 4. 起動する

```bash
./bin/nexora --config configs/nexora.local.json
```

起動時にマイグレーションが自動適用されます。ログに `nexora listening` が出たら:

```bash
curl http://127.0.0.1:8080/healthz
```

初回は `http://localhost:8080`（または公開 URL）を開いて最初のアカウントを登録します。最初のユーザーが管理者になります。

## 5. リバースプロキシの例

### Caddy

```text
forge.example {
    reverse_proxy 127.0.0.1:8080
}
```

### nginx

```nginx
server {
    listen 443 ssl;
    server_name forge.example;

    client_max_body_size 110m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

> `trusted_proxies` にプロキシの IP（ローカルなら `127.0.0.1/32`）が含まれている場合のみ、`X-Forwarded-For` などから実クライアント IP を採用します。プロキシが別ホストの場合はその IP / CIDR を追加してください。nginx の `client_max_body_size` は Git の push サイズに合わせて調整します。

Cloudflare Tunnel を使う場合は[Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)を参照してください。

## 6. systemd で常駐させる

`/etc/systemd/system/nexora.service` の例:

```ini
[Unit]
Description=Nexora federated Git forge
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
User=nexora
Group=nexora
WorkingDirectory=/opt/nexora
ExecStart=/opt/nexora/bin/nexora --config /etc/nexora/nexora.json
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/nexora

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now nexora
sudo journalctl -u nexora -f
```

`ReadWritePaths` には `data_dir` を指定してください。SSH を使う場合は `ssh_listen_addr`（既定 `127.0.0.1:2222`）を必要に応じて公開・ファイアウォール設定します。

## 7. アップグレード

```bash
# ソース更新後
cd web && npm ci --no-audit --no-fund && npm run build && cd ..
go build -trimpath -o bin/nexora ./cmd/nexora
sudo systemctl restart nexora
```

マイグレーションは起動時に自動適用されます。必ず事前にバックアップを取ってください。

## 次のページ

- [Docker Compose で動かす](/docs/install-docker/)
- [Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)
- [バックアップと鍵の管理](/docs/operations/)
