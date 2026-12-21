---
title: セキュリティ
description: Nexora とリレーのセキュリティモデル、秘密情報の扱い、認証、レート制限、SSRF 対策、運用上の注意点。
---

## 基本原則

- **Federation must not compromise local autonomy.** 連合はローカルインスタンスの管理権限を侵しません。
- パスワード、セッショントークン、API トークン、秘密鍵、メールアドレスなどの秘密情報はリモートインスタンスへ公開しません。
- **Authenticity と Authorization を分離**します。署名の検証に成功しても、そのインスタンスやユーザーを信用してはいけません。操作の許可は必ずローカル権限で別途判定します。

## `external_url` の安定性

`external_url` は単なる表示用 URL ではなく、次の値の基準になります。

- Actor / リポジトリ / Issue / PR の URI
- インスタンス鍵・アクター鍵の `keyId`
- セッション Cookie の `Secure` 属性と HSTS
- WebAuthn の RP ID と期待 origin
- clone URL とメール内リンク
- NP/1 署名の `@target-uri` / `@authority`

変更すると既存の署名済みデータや鍵 ID と整合しなくなるため、公開後に変えないでください。HTTPS 公開時は必ず `https://` の公開ホスト名を設定します。

## 認証

- パスワードは **Argon2id** でハッシュ化
- Web は `HttpOnly` + `SameSite=Lax`（HTTPS では `Secure`）のセッション Cookie と CSRF トークン
- Personal Access Token はハッシュ保存、スコープ（`api` / `git`）と任意の有効期限を設定可能
- パスキー（WebAuthn ES256）と TOTP 二要素認証に対応。TOTP の秘密鍵はマスターキーで暗号化して保存
- メールアドレスは非公開。メール確認・SMTP によるパスワードリセットに対応
- 最初に登録したユーザーが管理者。初期ユーザー作成後は `registration_enabled: false` を推奨
- 管理者はユーザーの昇格/降格・無効化が可能（最後の管理者は保護されます）

## 権限モデル

- ローカルリポジトリの Owner はローカル Actor に限定
- ローカル権限は `read` / `write` / `admin`
- リモート Actor に付与できるグラントは `read` / `write` のみ。Owner / Admin にはなれません
- プライベートリポジトリの未認可アクセスは、存在を漏らさないよう 404 を返します
- 保護ブランチ / タグ、Required Checks、必須レビュー、CODEOWNERS、アーカイブ、マージキューなどはサーバー側で強制されます

## 連合のセキュリティ

- HTTP 署名（Ed25519、RFC 9421 方式）+ アクター署名
- 時刻ウィンドウ ±5 分 + nonce によるリプレイ防止 + Event ID による重複排除
- インスタンスブロックは署名検証後、イベント処理前に適用
- 送信元の外部 URL 取得は HTTPS 必須で、ループバック・プライベート・リンクローカル・CGNAT・予約アドレスを拒否。リダイレクトも検証
- `federation_allow_private_networks` は開発・テスト専用。本番では `false` のままにする
- プライベートイベントは有効なグラントを持つ Actor のホームインスタンスだけで配信
- プライベート Git ケイパビリティは短命（15 分）で、リポジトリ・ref/commit・対象インスタンス・用途に限定

連合の詳細と制約は[連合 (NP/1)](/docs/federation/)を参照してください。

## リバースプロキシと `trusted_proxies`

プロキシ / Cloudflare Tunnel の背後では、`trusted_proxies` に含まれる接続元からの転送ヘッダーだけを信頼して実クライアント IP を解決します。未信頼の接続元からの `CF-Connecting-IP` / `X-Forwarded-For` などは無視されます。

- レート制限、セッション IP、監査ログは実クライアント IP を使います
- `trusted_proxies` が不足すると、全利用者がプロキシの IP で 1 つのレート制限バケットを共有してしまいます
- `trusted_proxies` を広く設定しすぎると、そのネットワークからヘッダーを偽装できます。必要なプロキシの IP / CIDR だけを指定してください

詳しくは[Cloudflare Tunnel で公開する](/docs/cloudflare-tunnel/)を参照してください。

## レート制限

- `/api/`（既定 600/分）、ログイン・登録（30/分）、`/federation/`（300/分）を Per-IP で制限
- 上限は `*_rate_limit_per_minute` で変更可能。`0` で無効
- 既定の `rate_limit_backend: memory` はプロセス単位。複数プロセスで共有する場合は `postgres`
- リレー経由で届いたリクエストは送信側インスタンスが認証済みのため、受信側の Per-IP 制限対象外です
- 公開リレーやエッジ側でも WAF レート制限を併用できます

## 秘密情報と鍵の管理

- `data_dir/master.key`（または `master_key_file`）はアクター鍵・インスタンス鍵・TOTP 秘密鍵などの暗号化に使うマスターキー / キーリングです。HTTP やログには出しません。ファイル権限は `0600` にしてください
- リレーのインスタンストークンは SHA-256 ハッシュのみ保存されます。トークンは登録時に一度だけ表示されます
- リレーの `admin_token` と `registration_token` は別の強いランダム値にし、管理画面は Cloudflare Access などでも保護してください
- 本番では `password_reset_return_token` を有効にしないでください（開発・テスト専用）
- データベースのパスワード、SMTP パスワード、リレートークンを含む設定ファイルは権限を絞って管理してください

鍵のローテーションとバックアップは[バックアップと鍵の管理](/docs/operations/)を参照してください。

## 監査とモデレーション

- 管理操作、権限変更、グラント、マージ、ブロック、鍵ローテーションなどは `audit_logs` に記録されます
- インスタンス管理者は連合先のインスタンスをブロックできます（`POST /api/v1/admin/instance-blocks`）。ブロック済みインスタンスからの inbox リクエストは 403 になり、配送対象からも除外されます
- 管理者は配信キューの状態確認、デッドレターの再試行、統計、クリーンアップを API / UI から実行できます

## 脅威モデルと信頼境界

Nexora は「インターネット上のリモートインスタンスは認証できても信頼しない」「リレーはトランスポートであり信頼境界の外にある」という前提で設計されています。

### 保護する資産

- ローカル Actor のパスワード、セッション、Personal Access Token、SSH 鍵、パスキー
- Actor 鍵・インスタンス鍵・`master.key`（キーリング）
- プライベートリポジトリの Git データ、Issue / PR、イベント、グラント情報
- ローカル権限、管理設定、監査ログ
- インスタンスの可用性

### 信頼境界

| 主体 / 経路 | 扱い |
|---|---|
| インスタンス管理者・リポジトリ Owner / Admin | ローカル権限を付与された主体として扱う。ただし管理操作は監査ログに記録する |
| ローカル Actor | 認証と CSRF 対策で保護する。権限はリポジトリ ACL / ロールで判定する |
| リモートインスタンス・リモート Actor | **認証はするが信頼しない**。署名の真正性を検証した後、必ずローカル ACL / グラントで認可する |
| Nexora Relay | **信頼しないトランスポート**。署名はエンドツーエンドで維持されるが、リレー事業者はトンネル内のペイロードを閲覧できる。プライベートデータを流す場合は信頼できるリレーを使うか直接 HTTPS を使う |
| リバースプロキシ / Cloudflare Tunnel | TLS 終端と転送ヘッダーを扱う。`trusted_proxies` に列挙した接続元からのヘッダーだけを信頼する |
| データベース・`data_dir`・ホスト | ローカル管理者と同等の信頼を置く。ホストや DB が侵害された場合、Nexora の保護は成立しない |

### 想定する攻撃と対策

| 想定する攻撃 | 対策 |
|---|---|
| リクエストの改ざん・なりすまし | インスタンス鍵による HTTP 署名（Ed25519、RFC 9421 方式）と `Content-Digest`、アクター署名。`keyId` と Actor / インスタンスの origin を照合 |
| リプレイ・重複配信 | 時刻ウィンドウ ±5 分、origin 単位の nonce、Event ID による冪等処理 |
| 過剰権限・権限昇格 | 真正性検証と認可を分離。リモート Actor は `read` / `write` まで。Owner / Admin はローカル専用。グラントはローカル Owner / Admin だけが変更可能 |
| プライベート情報の漏えい | 未認可アクセスは 404。プライベートイベントは有効なグラントを持つ Actor のホームインスタンスにだけ配信。TTL キャッシュ、剥奪時のパージ確認、短命・用途限定の Git ケイパビリティ |
| SSRF・悪意ある URL | 外部取得は HTTPS 必須、ループバック・プライベート・リンクローカル・CGNAT・予約アドレスを拒否し、リダイレクトを再検証。タイムアウトとサイズ上限 |
| 悪意ある Git 入力 | Git CLI をシェル経由で呼ばず引数配列で実行。ref / SHA / パスを検証。隠し PR ref と保護ブランチ / タグをフックで保護 |
| Webhook の偽装 | HMAC-SHA256 署名（`X-Nexora-Signature`）と Secret の暗号化保存。SSRF 対策クライアントを使用 |
| ブルートフォース・過負荷 | Argon2id、API / ログイン / Federation のレート制限、本文サイズ・タイムアウト上限、リレーの接続・リクエスト上限 |
| 秘密情報の漏えい | パスワード・トークン・秘密鍵・メールアドレスをリモートへ送らない。鍵は暗号化保存、リレーのインスタンストークンは SHA-256 ハッシュのみ保存 |

### 想定しないもの・残余リスク

- ホスト、データベース、`data_dir`、`master.key` が攻撃者に奪取された場合
- ローカル管理者・リポジトリ Owner のアカウントや端末が侵害された場合
- リモート Actor のホームインスタンスが侵害され、その Actor の鍵が悪用される場合（署名は有効になるが、操作はローカル認可の範囲に限定される）
- すでに clone / エクスポートされた Git データや、クライアント側に保存されたコピー
- 信頼できないリレー事業者によるペイロードの閲覧（リレーはアプリケーション層の暗号化トランスポートではありません）
- 大規模な DDoS や物理的な障害、バックアップの喪失
- 外部 CI / Webhook 受信側のセキュリティ（Nexora は内蔵 CI ランナーを提供しません）

## 検証可能性（仕様・テストベクタ・適合テスト）

NP/1 の仕様と検証用データは Go 実装から独立した形で公開しています。

- 仕様書: [`protocol/np/v1/spec.md`](https://github.com/nexora-gt/Nexora/blob/main/protocol/np/v1/spec.md)（所有権・権威行列、署名方式、配信、Private Federation、PR の固定、Security Considerations を含む）
- JSON Schema: [`protocol/np/v1/schema/`](https://github.com/nexora-gt/Nexora/tree/main/protocol/np/v1/schema)
- テストベクタ: [`protocol/np/v1/test-vectors/`](https://github.com/nexora-gt/Nexora/tree/main/protocol/np/v1/test-vectors)（有効 / 無効なイベント、discovery / actor / repository ドキュメント、権限マトリクス、Ed25519 署名ベクタ）
- 設計判断: [`docs/adr/0001-np1-authority-private-federation-pr-objects.md`](https://github.com/nexora-gt/Nexora/blob/main/docs/adr/0001-np1-authority-private-federation-pr-objects.md)

自分の環境で適合テストを実行できます。

```bash
git clone https://github.com/nexora-gt/Nexora.git
cd Nexora
go test ./internal/permission ./internal/federation/signing
go test ./tests -run TestProtocolSchemasAndVectors -v
```

`protocol/np/v1/test-vectors/README.md` に、各ベクタと対応するテストの対応表があります。仕様の解釈や実装に疑義がある場合は、ベクタと統合テスト（2 インスタンスをループバックで起動する公開・プライベート連合テスト）を手がかりに検証できます。第三者の実装・レビューがこれらのベクタをそのまま利用できるよう、言語非依存の JSON で記述しています。

## セキュリティチェックリスト（公開前）

- [ ] `external_url` を安定した公開 HTTPS オリジンにした
- [ ] `registration_enabled: false` にするか、登録を意図的に許可している
- [ ] `federation_allow_private_networks: false` である
- [ ] `trusted_proxies` を実際のプロキシ / Cloudflare Tunnel 構成に合わせた
- [ ] データベース・SMTP・リレーのトークンを推測不可能な値にした
- [ ] `master.key` とデータベースの両方をバックアップした
- [ ] TLS 終端を正しく設定し、`external_url` を HTTPS にした
- [ ] Cloudflare を使う場合、機械向けパスにチャレンジを適用していない
