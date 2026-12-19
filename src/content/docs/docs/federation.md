---
title: 連合 (NP/1)
description: Nexora Protocol（NP/1）の概要、公開連合とプライベート連合、リレー経由の配送、安全上の制約。
---

Nexora の連合は **NP/1（Nexora Protocol 1）** だけで行います。ActivityPub / ForgeFed は設計の参考にしているだけで、Nexora はそれらのワイヤー互換やブリッジを提供しません。

仕様の正本は各リポジトリの `protocol/np/v1/spec.md`、JSON Schema とテストベクタは `protocol/np/v1/` にあります。

## 発見と識別子

- インスタンスの発見: `GET /.well-known/nexora`
- Actor の解決: `GET /.well-known/webfinger?resource=acct:alice@forge.example`
- NodeInfo: `GET /.well-known/nodeinfo`, `GET /nodeinfo/2.1`
- Actor URI: `https://forge.example/users/alice`
- リポジトリ URI: `https://forge.example/alice/project`
- イベント URI: `https://forge.example/federation/v1/events/{id}`

公開 Actor / リポジトリは `Accept: application/nexora+json` で NP 表現を返します。通常のブラウザには HTML を返します。非公開オブジェクトは未認可アクセスに対して存在を漏らさないよう 404 を返します。

## 真正性と認可

受信側インスタンスは、受信した NP/1 リクエストに対して次の順で処理します。

1. HTTP 署名の検証（インスタンス鍵: `Signature-Input`, `Signature`, `Content-Digest`, `Date`, `Nexora-Nonce`）
2. 送信元インスタンスと Actor のホスト一致確認
3. アクター署名の検証（`Nexora-Actor-Signature`）
4. 時刻ウィンドウ（±5 分）と nonce によるリプレイ防止
5. Event ID による重複排除（inbox の冪等処理）
6. インスタンスブロックの確認
7. **ローカル権限による認可**（リポジトリ ACL / グラント）

**署名の検証に成功しても、その操作が許可されるとは限りません。** 真正性と認可は必ず別々に検証されます。また、リモート Actor に付与できる権限は **Read / Write まで**で、Owner と Admin は常にローカル Actor に限定されます。

## 公開連合

公開リポジトリでは、Issue・コメント・ラベル・マイルストーン・担当者、Pull Request・レビュー・マージ/クローズ/Ready、リポジトリの更新・削除（`repository.update` / `repository.delete`）などが署名付きイベントとして連合されます。公開リポジトリのイベントは購読先・関係するインスタンスへ配信され、非公開イベントを公開の discovery / outbox へ流す経路はありません。

## プライベート連合

プライベートリポジトリのデータは、**明示的なグラントを持つ Actor のホームインスタンスだけ**に配信されます。

### グラントの付与

リポジトリの Owner/Admin が設定画面または API で付与します。

```http
POST /api/v1/repos/{owner}/{repo}/grants
Content-Type: application/json

{"actor":"https://other.example/users/alice","role":"write","expiresAt":"2027-01-01T00:00:00Z"}
```

- ロールは `read` または `write` のみ
- 付与すると `repository.grant` イベントが相手インスタンスへ送られます
- プライベートイベントには `expires_at = now() + private_cache_ttl_hours` が設定されます

### グラントの剥奪

```http
DELETE /api/v1/repos/{owner}/{repo}/grants?actor=https%3A%2F%2Fother.example%2Fusers%2Falice&reason=offboarding
```

剥奪時は即座に権限を無効化し、`repository.revoke` を送信、対象インスタンスのキャッシュ削除確認（`repository.revoke.ack`）を待ちます。対象インスタンス側は他の有効なグラントがなければキャッシュ済みのプライベートイベントを削除します。

### プライベート Git ケイパビリティ

プライベートソースからのクロスインスタンス PR では、リポジトリ・ref/commit・対象インスタンス・用途に限定した短命の Git バンドルケイパビリティ（15 分）を使います。通常の読み取り権限を汎用トークンとして配ることはありません。

### 技術的限界

- **すでに clone / エクスポートされた Git データは回収できません。** 剥奪は将来のアクセス停止とキャッシュ削除を行いますが、クライアント側のコピーは消せません。
- プライベートソースから公開ターゲットへの PR は、提案コミットを公開します。マージ後のコミットは取り消せません。PR 作成時には明示的な確認が必要です。
- 恒久的にオフラインのホームインスタンスは剥奪に応答できません。所有インスタンスは新しい配送を拒否し続けます。

## リレー経由の配送

Nexora は `relay_url` が設定されている場合、送信リクエストをまずリレー経由で試し、リレーがルートできない場合（`target_not_registered` やタイムアウトなど）は直接 HTTPS にフォールバックします。どちらの経路でも元の NP/1 署名は維持されます。

- リレーは送信側・受信側の両方にとって外向き接続だけで完結します
- 受信側インスタンスは長いポーリングでリクエストを受け取り、ローカルの HTTP ハンドラーで処理します
- トンネル経由で受け入れられるのは `/federation/v1/inbox`、`/federation/v1/git/bundles`、公開ドキュメントの GET に限られます
- リレーは信頼しないトランスポートです。プライベートリポジトリを含むペイロードはリレー事業者から見えるため、信頼できるリレーを使ってください

詳細は[リレーサーバーを建てる](/docs/relay/)を参照してください。

## 公開に必要なもの

- 公開 HTTPS の `external_url`（安定したドメイン。パスなし）
- 正しい DNS（`forge.example` がインスタンスに到達できること）
- 外部から `/.well-known/nexora` と `/federation/v1/inbox` に到達できること（Cloudflare Tunnel でも可）
- 正しい時刻（署名の時刻ウィンドウは ±5 分）
- 本番では `federation_allow_private_networks: false` を維持すること

## テスト

リポジトリの統合テストは 2 インスタンスをループバック上で起動し、公開連合・プライベート連合・リレー経由の配送を検証します。実行方法は[開発・コントリビュート](/docs/development/)を参照してください。
