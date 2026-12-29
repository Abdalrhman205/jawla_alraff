import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'

const name: string = JSON.parse(readFileSync(new URL('../server/brand.json', import.meta.url), 'utf8')).name
const named = (text: string) => text.replaceAll('%APP%', name)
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
    base: demo ? './' : '/build/',
    publicDir: demo ? false : 'public',
    plugins: [
      react(),
      tailwind(),
      demoImages,
      { name: 'app-name', transformIndexHtml: { order: 'pre' as const, handler: named } },
      !demo && { name: 'manifest', generateBundle() { this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: named(readFileSync(new URL('manifest.webmanifest', import.meta.url), 'utf8')) }) } } satisfies Plugin,
      demo && { name: 'demo-head', transformIndexHtml: (html: string) => html.replace(/<link rel="(apple-touch-icon|icon|manifest)"[^>]*>/g, '').replace('</title>', `</title><meta name="claude:search" content="نسخة تجربة من نظام ${name}: واجهة المندوب للحصر والإرسال، ولوحة المشرف، ولوحتا المدير والمدير العام للمتابعة والاطلاع">`) },
      demo && viteSingleFile(),
    ],
    build: { outDir: demo ? 'dist-demo' : '../server/public/build', emptyOutDir: true },
    server: { proxy: { '/api': 'http://localhost:8000', '/sanctum': 'http://localhost:8000', '/images': 'http://localhost:8000', '/storage': 'http://localhost:8000' } },
    test: { environment: 'node', setupFiles: ['src/test-setup.ts'] },
  }
})
