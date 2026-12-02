import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages では https://<user>.github.io/<repo>/ で配信されるため、
// デプロイ時は BASE_PATH=/<repo>/ を渡す（GitHub Actions で自動設定）。
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt', // 更新の適用タイミングは main.tsx で決める
      injectRegister: false, // main.tsx で登録する
      manifest: {
        name: 'Fala! ブラジル・ポルトガル語',
        short_name: 'Fala!',
        description: '毎日10分、ブラジル・ポルトガル語の日常会話',
        lang: 'ja',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F2F2F7',
        theme_color: '#F2F2F7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 画面と教材JSONをすべて事前キャッシュ → 機内モードでも動く
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
