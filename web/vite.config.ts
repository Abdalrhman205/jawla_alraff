import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

const images = new URL('../server/public/images/products/', import.meta.url)

/** The demo is one self-contained page, so it carries the product photos inside it. */
const demoImages = {
  name: 'demo-images',
  resolveId: (id: string) => (id === 'virtual:demo-images' ? '\0demo-images' : null),
  load: (id: string) =>
    id === '\0demo-images'
      ? `export default ${JSON.stringify(Object.fromEntries(readdirSync(images).map((f) => [f, `data:image/jpeg;base64,${readFileSync(new URL(f, images)).toString('base64')}`])))}`
      : null,
}

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    base: demo ? './' : '/app/',
    publicDir: demo ? false : 'public',
    plugins: [
      react(),
      tailwind(),
      demoImages,
      demo && { name: 'demo-head', transformIndexHtml: (html: string) => html.replace(/<link rel="(apple-touch-)?icon"[^>]*>/g, '').replace('</title>', '</title><meta name="claude:search" content="نسخة تجربة من واجهة المندوب في نظام جولة الرف: زيارات اليوم والحصر والإرسال إلى المشرف">') },
      demo
        ? viteSingleFile()
        : VitePWA({
            registerType: 'prompt',
            manifest: {
              name: 'جولة الرف', short_name: 'جولة الرف', lang: 'ar', dir: 'rtl', display: 'standalone',
              start_url: '/app/', scope: '/app/', theme_color: '#0A1F3A', background_color: '#F5F7FA',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,png,woff2}'],
              navigateFallback: '/app/index.html',
              runtimeCaching: [{
                urlPattern: ({ url }) => url.pathname.startsWith('/images/products/') || url.pathname.startsWith('/storage/products/'),
                handler: 'CacheFirst',
                options: { cacheName: 'product-images', expiration: { maxEntries: 600 } },
              }],
            },
          }),
    ],
    build: { outDir: demo ? 'dist-demo' : '../server/public/app', emptyOutDir: true },
    server: { proxy: { '/api': 'http://localhost:8000', '/sanctum': 'http://localhost:8000', '/images': 'http://localhost:8000', '/storage': 'http://localhost:8000' } },
    test: { environment: 'node', setupFiles: ['src/test-setup.ts'] },
  }
})
