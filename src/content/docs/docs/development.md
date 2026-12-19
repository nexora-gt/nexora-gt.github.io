---
title: 開発・コントリビュート
description: リポジトリ構成、ビルド、テスト、統合テストの実行方法、ドキュメントサイトのビルド。
---

## リポジトリ構成

### `Nexora-Public`

```text
cmd/nexora/            サーバー / CLI エントリポイント
internal/              Go パッケージ（auth, federation, git, httpapi, ...）
web/                   React + Vite + TypeScript のフロントエンド
migrations/            埋め込み SQL マイグレーション
protocol/np/v1/        NP/1 仕様、JSON Schema、テストベクタ
configs/               設定例、cloudflared 例
scripts/               クイックスタート、チェックスクリプト
tests/                 統合・適合テスト
docs/                  運用ガイド、アーキテクチャ、ADR、計画
```

### `Nexora-relay-public`

```text
cmd/nexora-relay/      リレーのエントリポイント
internal/relayserver/  リレー本体（登録、トンネル、管理画面、プロキシ対応）
configs/               設定例、cloudflared 例
scripts/               クイックスタート、チェックスクリプト
```

### `Nexora-Official`

この公式サイト / ドキュメント（Astro + Starlight）。

```text
astro.config.mjs       サイドバー、テーマ、サイト設定
src/content/docs/docs/ 公開ドキュメント
src/pages/index.astro  ランディングページ
src/styles/            ブランド CSS
public/                favicon, robots.txt
```

## 必要な開発環境

- Go 1.27+
- Node.js 24+ / npm
- Git 2.55+（`git-http-backend` を含む）
- PostgreSQL 18+（統合テスト用）

Docker と `make` は不要です。

## ビルドとテスト

### ユニットテスト・型チェック

```bash
# Nexora
cd Nexora-Public
go test ./...
go vet ./...

# フロントエンド
cd web
npm ci --no-audit --no-fund
npm run build     # tsc --noEmit + vite build

# リレー
cd Nexora-relay-public
go test ./...
go vet ./...
```

`scripts/check.sh`（Git Bash）や `scripts/check.ps1`（PowerShell）を使うと、ユニットテスト・フロントエンドビルド・統合テストをまとめて実行できます。

### 統合テスト

PostgreSQL のテスト用データベースを用意し、`NEXORA_TEST_DATABASE_URL` を設定して実行します。テストはデータベース名に `test` が含まれることを確認し、テスト用スキーマ / DB をリセットします。

```bash
psql -U postgres -c "CREATE DATABASE nexora_test;"
export NEXORA_TEST_DATABASE_URL='postgres://postgres@127.0.0.1:5432/nexora_test?sslmode=disable'
go test -count=1 -tags=integration ./tests -v
```

統合テストは実際の PostgreSQL と Git CLI を使い、次を含みます。

- コア Forge（リポジトリ、Git push、Issue、PR、マージ）
- 公開・プライベート連合、鍵ローテーション、リプレイ / 改ざん / ブロック
- リレー経由の連合
- LFS（実 `git lfs` クライアント、lock / unlock を含む）、ブランチ・ラベル管理、SSH、Webhooks、リリース、通知、パスキーなど

### クイックスタートスクリプトのビルド確認

```bash
./scripts/quickstart.sh --build-only
# リレー
cd ../Nexora-relay-public
./scripts/quickstart.sh --build-only
```

## ローカル開発のヒント

- サーバーを直接起動する場合:

  ```bash
  go run ./cmd/nexora --config configs/nexora.local.json
  ```

- フロントエンドの開発サーバー（Vite）は `web/npm run dev` で起動できます。Vite の proxy は `/api`, `/.well-known`, `/federation`, `/healthz` を `http://127.0.0.1:8080` に転送します。
- リレーのローカル起動:

  ```bash
  go run ./cmd/nexora-relay --config configs/relay.example.json
  ```

- 開発用の DB はネイティブ PostgreSQL で構いません（Docker 必須ではありません）。

## ドキュメントサイトのビルド

`Nexora-Official` で:

```bash
npm install
npm run dev       # http://localhost:4321/
npm run build     # dist/
npm run preview
```

設定項目やスクリプトを変更した場合は、公式ドキュメント（`Nexora-Official/src/content/docs/docs/`）と各リポジトリの README / `docs/OPERATIONS.md` も合わせて更新してください。

## ライセンス

Nexora 本体と Nexora Relay は **GNU Affero General Public License v3.0 or later（AGPL-3.0-or-later）** です。コントリビュートする場合はライセンス条件に従ってください。
