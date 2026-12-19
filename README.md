# NEXORA Official Site

**Together, Independently.** — THE OPEN FORGE.
Independent instances. Connected developers. Open collaboration.

Nexora の公式ランディングページとドキュメントサイトです。Astro + Starlight の静的サイトとしてビルドし、GitHub Pages や Cloudflare Pages などに配信できます。

- ドキュメント: `src/content/docs/docs/`（日本語）
- ランディングページ: `src/pages/index.astro`
- デザイン: `src/styles/landing.css`, `src/styles/starlight.css`

## 開発

必要: Node.js 24 以上（npm 同梱）。

```bash
npm install
npm run dev       # http://localhost:4321/
npm run build     # dist/ に静的ファイルを生成
npm run preview   # ビルド結果を確認
```

## 構成

```text
astro.config.mjs            site / Starlight（サイドバー、ロケール、テーマ）
src/
  assets/logo.svg           ヘッダー・ヒーロー用ロゴ
  content/docs/docs/        公開ドキュメント
  pages/index.astro         ランディングページ
  styles/landing.css        ランディングページのデザイン
  styles/starlight.css      Starlight ドキュメントのブランド配色
public/                     favicon.svg, robots.txt
.github/workflows/deploy.yml  GitHub Pages へのビルド・デプロイ
```

## 公開ドメイン

公開 URL は `https://nexora-gt.github.io/` です。独自ドメインを使う場合は `astro.config.mjs` の `site` を変更し、`public/CNAME` にドメインを記載してください。

GitHub Pages で公開する場合:

1. このディレクトリを Public リポジトリとして push する
2. リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にする
3. `main` に push すると `.github/workflows/deploy.yml` がビルド・デプロイする

Cloudflare Pages で公開する場合は、ビルドコマンドを `npm run build`、出力ディレクトリを `dist` に設定します。

## ドキュメントの更新方針

- セットアップ手順は実際のリポジトリ（`Nexora-Public` / `Nexora-relay-public`）の設定・スクリプトと一致させてください
- コマンド例はコピー＆ペーストで動くように、環境依存の値は `<...>` で明示してください
- 設定項目を追加・変更したら `docs/configuration.md` と関連ページを更新してください
