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

## セキュリティチェックリスト（公開前）

- [ ] `external_url` を安定した公開 HTTPS オリジンにした
- [ ] `registration_enabled: false` にするか、登録を意図的に許可している
- [ ] `federation_allow_private_networks: false` である
- [ ] `trusted_proxies` を実際のプロキシ / Cloudflare Tunnel 構成に合わせた
- [ ] データベース・SMTP・リレーのトークンを推測不可能な値にした
- [ ] `master.key` とデータベースの両方をバックアップした
- [ ] TLS 終端を正しく設定し、`external_url` を HTTPS にした
- [ ] Cloudflare を使う場合、機械向けパスにチャレンジを適用していない
