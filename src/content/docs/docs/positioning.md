---
title: Nexora の立ち位置と使いどころ
description: Nexora が得意な領域、標準では提供しないもの、既存の Git サービスとの併用パターン。
---

## すべてを置き換えなくてよい

Nexora は **GitHub / GitLab / Forgejo / Gitea の全機能を置き換える製品ではありません**。得意なのは、自分で管理するインスタンスを正本にしながら、信頼できる相手のインスタンスと NP/1 で Issue・Pull Request・レビューをやり取りする構成です。

既存の CI、公開ミラー、Issue トラッカーをすべて Nexora に移す必要はありません。「リポジトリの所有と連合」に Nexora を使い、それ以外は既存の仕組みと組み合わせることを想定しています。

## 現時点の対応範囲

| 項目 | 現状 |
|---|---|
| データベース | **PostgreSQL 18+ のみ**。SQLite バックエンドはありません |
| 連合プロトコル | **NP/1 のみ**。ActivityPub / ForgeFed とのブリッジや適合はありません |
| 内蔵 CI/CD ランナー | ありません。Webhooks と Commit Status API で外部 CI と連携します（[CI/CD 連携](/docs/ci-cd/)） |
| GitHub Actions 互換 | ありません |
| パッケージ / コンテナレジストリ | ありません（Git LFS と Release Assets は提供） |
| GitHub / Gitea からのインポート | 専用インポータはありません。Git の clone / push で履歴・ブランチ・タグを移行できます（[移行ガイド](/docs/import/)） |
| Issues / PR / Wiki の一括移行 | 専用ツールはありません。必要なデータは REST API で個別に移行します |
| 公式インスタンスの可用性 | 現在開発中のため、常時起動していません。SLA はありません |

## 向いている使い方

- **自宅・社内の正本リポジトリ**: リポジトリと権限を自分のインスタンスに置き、外部 CI には Webhook と Commit Status で結果だけを報告させる
- **信頼できる相手との Private Federation**: プライベートリポジトリを、明示的なグラントを持つ Actor のホームインスタンスにだけ配信する
- **複数インスタンス間のコラボレーション**: 別ドメインのインスタンス同士で Issue・PR・レビューを交わし、PR の base/head を隠し ref に固定してソース削除後も差分を維持する
- **NAT 越しの接続**: 公開ポートを持たないインスタンス同士を、信頼できる Nexora Relay 経由で接続する

## 向いていない使い方

次のような「オールインワン」を 1 つのソフトウェアで完結させたい場合は、Nexora だけでは足りません。別の forge を選ぶか、外部サービスと併用してください。

- GitHub Actions 相当の内蔵 CI ランナーやワークフロー実行を標準で使いたい
- コンテナ / パッケージレジストリを同じサービスで運営したい
- SQLite だけで 1 ファイル・少ないメモリで動かしたい
- 中央集権型 SaaS の可用性・SLA・サポートをそのまま期待したい
- GitHub の Issues / PR / Wiki / 設定を一括で自動移行したい

## 既存サービスとの併用パターン

### 1. Git の正本は Nexora、CI は外部

Nexora に clone / push し、Webhook で外部 CI（GitHub Actions、Gitea / Forgejo Actions、Jenkins、Buildkite、自前ランナーなど）を起動します。CI は結果を Commit Status API に報告し、ブランチ保護の必須チェックや自動マージと連携できます。Nexora 側に CI のコードやシークレットを置く必要はありません。

### 2. 公開ミラーとして既存サービスを併用する

Nexora を正本にし、GitHub や Gitea へ branch / tag をミラーする運用ができます。Nexora に内蔵のミラー機能はないため、`git clone --mirror` と明示的な refspec の push を cron / CI で実行します。Git 履歴は同期できますが、Issues / PR / レビューは同期されません。

### 3. 既存サービスから Nexora へ Git 履歴を移行する

GitHub / Gitea から `git clone --mirror` で取得し、Nexora の空リポジトリへ push します。Issues / PR などは REST API で必要に応じて移行します。手順と制約は[GitHub / Gitea から移行・インポートする](/docs/import/)を参照してください。

## 次に読む

- [GitHub / Gitea から移行・インポートする](/docs/import/)
- [CI/CD と外部連携（Webhook / Commit Status）](/docs/ci-cd/)
- [性能とサイジング](/docs/performance/)
- [連合 (NP/1)](/docs/federation/)
