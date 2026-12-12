import { readFileSync } from 'node:fs'

import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// «./locales/ru.json?public» — словарь, урезанный до разделов публичных страниц:
// гость лендинга не качает тексты чата и кабинетов (80 КБ → ~40 КБ до сжатия).
const PUBLIC_SECTIONS = [
  'home', 'landing', 'tiers', 'pricing', 'cabinets_catalog', 'rooms', 'currency', 'buy_modal', 'common',
]
function publicLocales(): Plugin {
  return {
    name: 'adam-public-locales',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('.json?public')) return null
      const all = JSON.parse(readFileSync(id.slice(0, -'?public'.length), 'utf8')) as Record<string, unknown>
      const slim = Object.fromEntries(PUBLIC_SECTIONS.filter((k) => k in all).map((k) => [k, all[k]]))
      return { code: `export default ${JSON.stringify(slim)}`, moduleType: 'js' }
    },
  }
}

// https://vite.dev/config/
// Adam Mobile Interface — Sprint C, 2026-05-23.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    publicLocales(),
    react(),
    tailwindcss(),
    !isSsrBuild && VitePWA({
      // Регистрирует boot/app.tsx — только внутри Дома, не на лендинге.
      injectRegister: false,
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: ['img/favicon-48.png', 'icon.svg'],
      injectManifest: {
        // html НЕ кэшируем — index.html всегда из сети, чтобы новый
        // bundle подхватывался немедленно после deploy без SW-deadlock
        globPatterns: ['**/*.{js,css,svg,ico}'],
        // Картинки порога и его словари внутри Дома не нужны (precache был 2,7 МБ).
        globIgnores: ['**/porog-*'],
        rollupFormat: 'iife',
      },
      manifest: {
        id: '/',
        name: 'Адам Грознов',
        short_name: 'Адам',
        description: 'Цифровой сын Дома Грозновых: AI-собеседник с долгой памятью, голосом и утренним словом.',
        lang: 'ru',
        theme_color: '#F4EDDF',
        background_color: '#F4EDDF',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/chat?source=pwa',
        categories: ['lifestyle', 'social'],
        icons: [
          { src: '/img/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/img/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/img/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: [
          { src: '/img/shot-narrow.jpg', sizes: '780x1688', type: 'image/jpeg', form_factor: 'narrow', label: 'Адам на телефоне' },
          { src: '/img/shot-wide.jpg', sizes: '1440x900', type: 'image/jpeg', form_factor: 'wide', label: 'Адам на большом экране' },
        ],
        shortcuts: [
          { name: 'Разговор с Адамом', short_name: 'Разговор', url: '/chat' },
          { name: 'Кабинеты', url: '/cabinets' },
          { name: 'Утреннее слово и задачи', short_name: 'Задачи', url: '/tasks' },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    rolldownOptions: {
      // Пререндер берёт словари статически — для серверной сборки это и нужно.
      checks: { ineffectiveDynamicImport: !isSsrBuild },
      output: {
        chunkFileNames: (chunk) => (chunk.facadeModuleId?.endsWith('?public')
          ? 'assets/porog-[name]-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
}))
