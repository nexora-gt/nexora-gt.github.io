---
title: アーキテクチャ
description: Nexora 本体とリレーのコンポーネント構成、リクエスト経路、ストレージ、セキュリティ境界。
---

## 全体構成

```text
┌─────────────────────────┐        ┌─────────────────────────┐
│  Nexora インスタンス A   │        │  Nexora インスタンス B   │
│  ┌───────────────────┐  │        │  ┌───────────────────┐  │
│  │ Web UI (React)    │  │        │  │ Web UI (React)    │  │
│  │ REST API          │  │  NP/1  │  │ REST API          │  │
│  │ Git Smart HTTP    │◄─┼────────┼─►│ Git Smart HTTP    │  │
│  │ SSH Git           │  │ HTTPS  │  │ SSH Git           │  │
│  └─────────┬─────────┘  │        │  └─────────┬─────────┘  │
│            │            │        │            │            │
│  ┌─────────▼─────────┐  │        │  ┌─────────▼─────────┐  │
│  │ PostgreSQL        │  │        │  │ PostgreSQL        │  │
│  │ Git bare repos    │  │        │  │ Git bare repos    │  │
│  └───────────────────┘  │        │  └───────────────────┘  │
└────────────┬────────────┘        └────────────┬────────────┘
             │ outbound long poll              │
             └──────────────┬──────────────────┘
                    ┌───────▼────────┐
                    │  Nexora Relay  │  np-relay/1
                    │  (untrusted)   │
                    └────────────────┘
```

- **Nexora 本体**: 単一の Go バイナリ。Web UI のビルド成果物を `embed` し、PostgreSQL と Git CLI を使う
- **Nexora Relay**: データベース不要の単一 Go バイナリ。転送のみを担当する信頼しないトランスポート

## リクエスト経路

| 経路 | パス | 説明 |
|---|---|---|
| Web UI | ブラウザの各ルート | React SPA。Go バイナリに埋め込んだ静的ファイルを配信 |
| REST API | `/api/v1/...` | JSON。セッション Cookie + CSRF、または Bearer PAT（`api` スコープ） |
| Git Smart HTTP | `/{owner}/{repo}.git/...` | Go が認証・認可してから `git-http-backend` に委譲。Basic PAT（`git` スコープ）または匿名（公開リポジトリ） |
| Git LFS | `/{owner}/{repo}.git/info/lfs/...` | Batch API、SHA-256 検証付きオブジェクト保存 |
| SSH Git | `ssh_listen_addr` | `golang.org/x/crypto/ssh`。`git-upload-pack` / `git-receive-pack` のみ許可 |
| 発見 | `/.well-known/nexora`, `/webfinger`, `/nodeinfo`, `/nodeinfo/2.1` | NP/1 / WebFinger / NodeInfo |
| 連合 | `/federation/v1/inbox`, `/federation/v1/events/{id}`, `/federation/v1/git/bundles`, `/users/{username}`, リポジトリ URI（`Accept: application/nexora+json`） | NP/1 イベント・ドキュメント・バンドル |

## 主要パッケージ

- `identity` — Actor URI、UUIDv7、Ed25519 鍵生成・保管、組織
- `auth` — Argon2id、セッション、CSRF、PAT、パスキー、TOTP、メール確認
- `permission` — ローカルロールとリモート Actor の制限
- `repository` — リポジトリ、可視性、メンバー、フォーク、スター、トピック
- `git` — Git CLI ラッパー、Smart HTTP、読み取り API、PR 固定 ref、マージ処理
- `issue` — Issue、コメント、ラベル、マイルストーン、テンプレート
- `pullrequest` — PR、レビュー、マージ（merge / squash / rebase）、自動マージ、マージキュー、保護ルール、CODEOWNERS
- `federation` — NP/1 署名、discovery、イベントエンベロープ、outbox/inbox、SSRF 安全クライアント
- `relay` — リレーへのトンネルクライアント、長いポーリング受信、直接 HTTPS フォールバック
- `httpapi` — REST API、Git/LFS HTTP、Web UI 配信、リレー配送先ハンドラー
- `webhook`, `release`, `commitstatus`, `notification`, `sshgit` など

## ストレージ

- **PostgreSQL**: メタデータ、権限、グラント、Outbox/Inbox、配信キュー、監査ログ、レート制限バケット
- **`<data_dir>/repos/<repository-uuid>.git`**: bare リポジトリ。URL 名を変更してもストレージは移動しない
- **`<data_dir>/master.key`**: マスターキー / キーリング
- **`<data_dir>/ssh_host_ed25519_key`**: SSH ホスト鍵
- **`<data_dir>/lfs/objects/<aa>/<bb>/<oid>`**: LFS オブジェクト
- **`<data_dir>/spool/`**: 一時バンドル / ケイパビリティ

マイグレーションは `migrations/` にあり、バイナリに埋め込まれて起動時に自動適用されます。

## セキュリティ境界

- 公開・非公開リポジトリのアクセスチェックは、API と Git の両方でサービス層が行う
- リモート Actor は Owner / Admin になれない（最大 `read` / `write`）
- 連合リクエストは真正性を検証したあと、必ずローカルの認可を通す
- インスタンスブロックは署名検証後、イベント処理前に適用
- アウトバウンドの連合取得は HTTPS 必須の SSRF 安全クライアントを使用し、ループバック・プライベート・リンクローカル・メタデータアドレスを拒否（テスト用設定を除く）
- プライベートイベントは明示的に許可されたインスタンスにだけ配信し、公開 discovery / outbox 経路に書かない
- 隠し PR ref（`refs/nexora/pr/*`）はクライアントから隠し、pre-receive フックでも拒否する
- リレーはあくまでトランスポートであり、署名・認可・リプレイ防止はエンドツーエンドで Nexora が行う

## プロトコル仕様

NP/1 の規範仕様は `Nexora-Public/protocol/np/v1/spec.md`、JSON Schema と準拠テストベクタは `protocol/np/v1/schema/` と `protocol/np/v1/test-vectors/` にあります。
