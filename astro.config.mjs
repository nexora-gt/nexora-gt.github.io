import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// Nexora Official Site / Documentation.
// Set `site` to the final public origin and add public/CNAME when using a
// custom domain.
export default defineConfig({
  site: 'https://nexora-gt.github.io',
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'NEXORA',
      description:
        'Together, Independently. — THE OPEN FORGE. Independent instances. Connected developers. Open collaboration.',
      logo: {
        src: './src/assets/logo.svg',
        alt: 'NEXORA',
      },
      favicon: '/favicon.svg',
      defaultLocale: 'root',
      locales: {
        root: { label: '日本語', lang: 'ja' },
      },
      customCss: ['./src/styles/starlight.css'],
      sidebar: [
        {
          label: 'はじめに',
          items: [
            { label: 'ドキュメント概要', slug: 'docs' },
            { label: 'Nexora とは', slug: 'docs/overview' },
            { label: '立ち位置と使いどころ', slug: 'docs/positioning' },
            { label: 'クイックスタート', slug: 'docs/quickstart' },
            { label: 'GitHub / Gitea から移行', slug: 'docs/import' },
          ],
        },
        {
          label: 'セットアップ',
          items: [
            { label: 'Docker Compose で動かす', slug: 'docs/install-docker' },
            { label: 'ネイティブに動かす', slug: 'docs/install-native' },
            { label: 'リレーサーバーを建てる', slug: 'docs/relay' },
            { label: 'Cloudflare Tunnel で公開する', slug: 'docs/cloudflare-tunnel' },
            { label: '設定リファレンス', slug: 'docs/configuration' },
          ],
        },
        {
          label: '使う・運用する',
          items: [
            { label: '連合 (NP/1)', slug: 'docs/federation' },
            { label: 'セキュリティ', slug: 'docs/security' },
            { label: 'CI/CD と外部連携', slug: 'docs/ci-cd' },
            { label: '性能とサイジング', slug: 'docs/performance' },
            { label: 'バックアップと鍵の管理', slug: 'docs/operations' },
            { label: 'トラブルシューティング', slug: 'docs/troubleshooting' },
          ],
        },
        {
          label: 'リファレンス',
          items: [
            { label: 'アーキテクチャ', slug: 'docs/architecture' },
            { label: '開発・コントリビュート', slug: 'docs/development' },
          ],
        },
        {
          label: '公式サービス',
          items: [
            { label: 'Nexora 公式インスタンス ↗', link: 'https://nexora.studio-nosa.live/' },
            { label: 'Nexora Relay（公式）↗', link: 'https://nexora-relay.studio-nosa.live/' },
          ],
        },
      ],
    }),
  ],
});
