---
title: Nexora とは
description: Nexora の設計思想、コンポーネント、必要なソフトウェア、最初に知っておくべき前提。
---

Nexora は、個人でも小規模チームでも運用できる軽量な **分散型 Git Forge** です。GitHub のような中央サービスに依存せず、各自が独立したインスタンスを持ち、**NP/1（Nexora Protocol 1）** でリポジトリ・Issue・Pull Request・レビューをやり取りします。

## 設計の柱

| 柱 | 内容 |
|---|---|
| ローカル自律性 | ユーザー、リポジトリ、権限、データはそのインスタンスが所有する。連合は管理権限を委譲しない |
| 真正性と認可の分離 | HTTP 署名・アクター署名の検証と、ローカル権限による認可を必ず別々に行う |
| プライベート連合 | 非公開リポジトリは明示的なグラントを持つ Actor のホームインスタンスだけに配信する |
| PR の耐久性 | ターゲットインスタンスが base/head を隠し ref に固定し、ソース削除後も PR を維持する |
| リレー | 公開ポートを持たないインスタンス同士を、`np-relay/1` のリレー経由で接続できる |
| シンプルさ | 単一 Go バイナリ + PostgreSQL + Git CLI。Redis やメッセージブローカーは不要 |

## コンポーネント

- **Nexora 本体（`Nexora-Public`）**
  - Go 製 HTTP サーバー（`cmd/nexora`）
  - React + Vite + TypeScript の Web UI（Go バイナリに埋め込み）
  - PostgreSQL（メタデータ・権限・Outbox/Inbox・監査ログ）
  - Git CLI による bare リポジトリ管理、Smart HTTP（`git-http-backend`）、SSH Git サーバー
- **Nexora Relay（`Nexora-relay-public`）**
  - データベース不要の単一 Go バイナリ
  - インスタンスの登録・トークン管理・長いポーリングによるリクエストトンネル
  - `/admin` の管理ダッシュボード（`admin_token` で保護）
- **NP/1**
  - JSON over HTTPS、Ed25519 署名、WebFinger / well-known による発見、inbox/outbox
  - ActivityPub / ForgeFed は**参考にしているだけ**で、実装・ブリッジは NP/1 のみ

## 必要なソフトウェア

### ネイティブ実行

| ソフトウェア | バージョン目安 | 用途 |
|---|---|---|
| Go | 1.27 以上 | サーバーのビルド・実行 |
| Node.js / npm | Node 24 以上 | Web UI のビルド |
| Git | 2.55 以上（`git-http-backend` を含む） | リポジトリ操作・Smart HTTP |
| PostgreSQL | 18 以上 | メタデータ・キュー・監査ログ |

Docker と `make` は必須ではありません。

### Docker Compose を使う場合

- Docker Engine / Docker Desktop（Compose v2 対応）
- 追加のソフトウェアは不要です（PostgreSQL と Nexora をコンテナで起動します）

### リレーだけを動かす場合

- Go 1.27 以上、または Docker
- PostgreSQL は不要です

## 主な機能

- **Git / リポジトリ**: Smart HTTP、SSH Git、ブランチの作成・削除、タグ、フォーク（alternates）、アーカイブ、Git LFS（Batch API + ファイルロック `git lfs lock/unlock`）
- **コラボレーション**: Issue（テンプレート、マイルストーン、ラベル管理、担当者）、Pull Request（レビュー、マージ / squash / rebase、ドラフト、自動マージ、マージキュー、CODEOWNERS、必須チェック、保護ブランチ / タグ）、Wiki、Snippets、Releases + アセット
- **発見・通知**: Explore / グローバル検索 / コード検索、スター、トピック、通知センター、Webhooks、メール通知
- **アカウント**: Argon2id、セッション + CSRF、スコープ付き PAT、パスキー、TOTP、メール確認、パスワードリセット
- **連合 / 運用**: NP/1（公開・プライベート連合、グラント、鍵ローテーション）、Nexora Relay（np-relay/1）、管理コンソール、監査ログ、Cloudflare Tunnel 対応

## Nexora が標準で提供しないもの

Nexora は既存の forge をすべて置き換える製品ではありません。現時点の対応範囲は次のとおりです。

- データベースは **PostgreSQL 18+ のみ**（SQLite バックエンドなし）
- 連合は **NP/1 のみ**（ActivityPub / ForgeFed とのブリッジなし）
- **内蔵 CI/CD ランナー、GitHub Actions 互換、パッケージ / コンテナレジストリなし**。外部 CI とは Webhooks と Commit Status API で連携
- GitHub / Gitea 専用のインポータなし。Git 履歴は `git` で移行可能

得意な用途と併用パターンは[立ち位置と使いどころ](/docs/positioning/)、移行手順は[GitHub / Gitea から移行・インポートする](/docs/import/)、外部 CI との連携は[CI/CD と外部連携](/docs/ci-cd/)を参照してください。

## 最初に知っておくべき前提

- **`external_url` は公開オリジンに固定**してください。Actor URI、リポジトリ URI、インスタンス鍵 ID、WebAuthn の RP ID、clone URL はすべて `external_url` から作られます。後から変更すると既存データと鍵の整合性が壊れます。
- 本番では **HTTPS** で公開してください。TLS は Caddy / nginx / Cloudflare Tunnel などで終端できます。
- 最初に登録したユーザーがそのインスタンスの**管理者**になります。初期ユーザーを作ったら、必要に応じて `registration_enabled` を `false` にしてください。
- リモートインスタンスには秘密情報（パスワード、セッショントークン、API トークン、秘密鍵、メールアドレス）を送りません。
- データのバックアップには **PostgreSQL と `data_dir`（Git リポジトリ・`master.key`）の両方**が必要です。詳しくは[バックアップと鍵の管理](/docs/operations/)を参照してください。
- Nexora には `docs/` と `protocol/np/v1/spec.md` が同梱されています。プロトコルの詳細はそちらが正本です。

## 次に読む

- [Nexora の立ち位置と使いどころ](/docs/positioning/)
- [クイックスタート](/docs/quickstart/)
- [Docker Compose で動かす](/docs/install-docker/)
- [ネイティブに動かす](/docs/install-native/)
- [リレーサーバーを建てる](/docs/relay/)
- [GitHub / Gitea から移行・インポートする](/docs/import/)
- [CI/CD と外部連携（Webhook / Commit Status）](/docs/ci-cd/)
- [性能とサイジング](/docs/performance/)
