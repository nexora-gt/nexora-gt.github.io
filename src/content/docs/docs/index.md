---
title: ドキュメント
description: Nexora のセットアップ、運用、リレーサーバー、連合プロトコル NP/1 のドキュメント。
---

**NEXORA** — *Together, Independently.*
**THE OPEN FORGE.**
Independent instances. Connected developers. Open collaboration.

Nexora は、誰でも自分のインスタンスを持てる軽量な分散型 Git Forge です。このドキュメントでは、Nexora 本体と Nexora Relay を「とりあえず動かす」ところから、公開・運用・バックアップまでを扱います。

## 公式サービス

- [Nexora 公式インスタンス](https://nexora.studio-nosa.live/) — Nexora プロジェクトが運営する公式インスタンス（現在開発中のため、常時起動していません）
- [Nexora Relay（公式）](https://nexora-relay.studio-nosa.live/) — Nexora プロジェクトが運営する公式の `np-relay/1` リレーサーバー

> **注意:** Nexora 公式インスタンスは現在開発中のため、常時起動していません。予告なく停止・再開することがあります。

## はじめての方

- [Nexora とは](/docs/overview/) — 特徴と構成、必要なもの
- [Nexora の立ち位置と使いどころ](/docs/positioning/) — 得意な領域、標準で提供しないもの（SQLite 非対応、内蔵 CI ランナーなし）、既存サービスとの併用
- [クイックスタート](/docs/quickstart/) — Docker / ネイティブ / リレーを最短で起動
- [GitHub / Gitea から移行・インポートする](/docs/import/) — Git 履歴・branch / tag・LFS の移行手順と制約

## セットアップ

- [Docker Compose で動かす](/docs/install-docker/) — `docker compose up` で Nexora + PostgreSQL を起動
- [ネイティブに動かす](/docs/install-native/) — Go + Node.js + PostgreSQL で直接ビルドして起動
- [リレーサーバーを建てる](/docs/relay/) — NAT 越しに連合するための `np-relay/1` サーバー
- [Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/) — Nexora / リレーを Cloudflare Tunnel の背後に置く
- [設定リファレンス](/docs/configuration/) — Nexora とリレーの全設定項目

## 使う・運用する

- [連合 (NP/1)](/docs/federation/) — 公開・プライベート連合の仕組みと制約
- [セキュリティ](/docs/security/) — 署名・認可・脅威モデル・秘密情報・レート制限・検証可能性
- [CI/CD と外部連携（Webhook / Commit Status）](/docs/ci-cd/) — 内蔵ランナーなしで外部 CI と連携する方法
- [性能とサイジング](/docs/performance/) — アイドル時の実測例、小規模 VPS の目安、容量特性、計測スクリプト
- [バックアップと鍵の管理](/docs/operations/) — バックアップ、復元、鍵ローテーション、アップグレード
- [トラブルシューティング](/docs/troubleshooting/) — 起動しない・つながらないときのチェックリスト

## リファレンス

- [アーキテクチャ](/docs/architecture/) — コンポーネントとリクエスト経路
- [開発・コントリビュート](/docs/development/) — ビルド、テスト、リポジトリ構成

## 設計上の前提

- プロトコルは **NP/1 のみ**です。ActivityPub / ForgeFed との互換レイヤーは提供しません。
- 連合はローカルの自律性を侵しません。リモート Actor に付与できる権限は **Read / Write まで**で、Owner と Admin は常にローカルです。
- パスワード・セッショントークン・秘密鍵・メールアドレスなどの秘密情報は、リモートインスタンスへ公開しません。
- **真正性（送信元の真正性）と認可（操作の許可）は別々に検証**されます。署名が有効でも、その操作が許可されるとは限りません。
- Nexora 本体とリレーは **AGPL-3.0-or-later** で公開されています。
