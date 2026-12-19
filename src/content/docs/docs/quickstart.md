---
title: クイックスタート
description: Docker またはネイティブ環境で Nexora とリレーを最短で起動し、最初のリポジトリを作るまで。
---

ここでは最短で Nexora を起動し、リポジトリを作って Git で push するところまでを説明します。細かい設定や本番運用は各ページを参照してください。

> まず公式インスタンスを試す場合は [Nexora 公式インスタンス](https://nexora.studio-nosa.live/) を、公式リレーは [Nexora Relay（公式）](https://nexora-relay.studio-nosa.live/) を開いてください。
> Nexora 公式インスタンスは現在開発中のため、常時起動していません。予告なく停止・再開することがあります。

## 1. Nexora を起動する

### 方法 A: Docker Compose（おすすめ・最短）

Nexora のソースディレクトリ（`Nexora-Public`）で実行します。

```bash
docker compose up --build -d
```

- Web UI のビルド、Go バイナリのビルド、PostgreSQL の起動、マイグレーション適用まで自動で行われます。
- `http://localhost:8080` を開きます。
- ログを確認するには `docker compose logs -f nexora`、停止は `docker compose down` です。
- 初回の `POSTGRES_PASSWORD` はデフォルトのままなので、公開環境では必ず変更してください（[Docker Compose で動かす](/docs/install-docker/)参照）。

### 方法 B: ネイティブに起動する

Go 1.27+、Node.js 24+、Git、PostgreSQL 18+ が必要です。まず PostgreSQL にユーザーとデータベースを作ります。

```bash
psql -U postgres -c "CREATE USER nexora WITH PASSWORD 'nexora' CREATEDB;"
psql -U postgres -c "CREATE DATABASE nexora_dev OWNER nexora;"
```

次に `Nexora-Public` でクイックスタートスクリプトを実行します。

```bash
./scripts/quickstart.sh
```

Windows PowerShell の場合:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\quickstart.ps1
```

スクリプトは次の処理を行います。

1. 依存関係のインストール（`web/node_modules` がない場合）と Web UI のビルド
2. Go バイナリのビルド（`bin/nexora` / `bin/nexora.exe`）
3. 環境変数または既定値で Nexora を起動

接続先を変えたい場合は環境変数で上書きします。

```bash
NEXORA_DATABASE_URL='postgres://nexora:nexora@127.0.0.1:5432/nexora_dev?sslmode=disable' \
NEXORA_EXTERNAL_URL='http://localhost:8080' \
./scripts/quickstart.sh
```

PowerShell:

```powershell
$env:NEXORA_DATABASE_URL = 'postgres://nexora:nexora@127.0.0.1:5432/nexora_dev?sslmode=disable'
$env:NEXORA_EXTERNAL_URL = 'http://localhost:8080'
.\scripts\quickstart.ps1
```

`configs/nexora.local.json` を置いておくと、スクリプトは自動で `--config configs/nexora.local.json` を付けて起動します（環境変数はファイルより優先されます）。`--build-only` / `-BuildOnly` でビルドだけ行うこともできます。

> PostgreSQL が別ホスト・別ポートの場合は `NEXORA_DATABASE_URL` を設定してください。データディレクトリの既定値は `./data` です（`NEXORA_DATA_DIR` で変更可能）。

## 2. 最初のアカウントとリポジトリを作る

1. `http://localhost:8080` を開き、**Register** から最初のアカウントを作成します。最初のユーザーはインスタンス管理者になります。
2. ヘッダーから新しいリポジトリを作成します（例: `alice/project`）。
3. **Settings → Access tokens** で Personal Access Token を作成します。Git 認証には `git` スコープが必要です。
4. リポジトリを clone して push します。

```bash
git clone http://alice:<YOUR_TOKEN>@localhost:8080/alice/project.git
cd project
echo "# Hello Nexora" > README.md
git add README.md
git commit -m "initial commit"
git push -u origin main
```

SSH を使う場合は **Settings → SSH keys** に公開鍵を登録し、`ssh://git@localhost:2222/alice/project.git` を使います（`ssh_listen_addr` は既定で `127.0.0.1:2222`）。

## 3. リレーサーバーを起動する（任意）

Nexora インスタンス同士をリレー経由でつなぎたい場合、`Nexora-relay-public` でリレーを起動します。

```bash
cd Nexora-relay-public
./scripts/quickstart.sh
```

Windows PowerShell:

```powershell
cd Nexora-relay-public
.\scripts\quickstart.ps1
```

または Docker で:

```bash
docker compose up --build -d
```

動作確認:

```bash
curl http://localhost:19090/healthz
curl http://localhost:19090/relay/v1/status
```

リレーの設定・Nexora からの登録・管理画面については[リレーサーバーを建てる](/docs/relay/)を参照してください。

## 4. Cloudflare Tunnel や独自ドメインで公開する

本番・公開環境では `external_url` を公開 HTTPS オリジンに設定してください。

```json
{
  "external_url": "https://forge.example",
  "listen_addr": "127.0.0.1:8080"
}
```

- Caddy / nginx の場合は [ネイティブに動かす](/docs/install-native/) の例を参照
- Cloudflare Tunnel の場合は [Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/) を参照

## 次に読む

- [設定リファレンス](/docs/configuration/)
- [連合 (NP/1)](/docs/federation/)
- [セキュリティ](/docs/security/)
- [トラブルシューティング](/docs/troubleshooting/)
