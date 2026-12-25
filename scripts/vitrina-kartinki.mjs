// Картинки витрины из самой страницы: OG для соцсетей (все языки порога) и снимки для
// манифеста PWA. Запускать руками после смены первого экрана, файлы — в git:
//   npm run build && npx vite preview --port 4179 &
//   PLAYWRIGHT=<путь к playwright-core> node scripts/vitrina-kartinki.mjs http://127.0.0.1:4179
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

// Перечень языков — тот же, что у страниц: из серверной сборки, оставленной npm run build.
import { langTag, PUBLIC_LANGS, RTL_LANGS } from '../node_modules/.prerender/prerender.js'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright-core')
const base = process.argv[2]
const img = join(import.meta.dirname, '..', 'public', 'img')
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })

async function open(width, height, scale, mobile) {
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, locale: 'ru-RU',
  })
  await ctx.addInitScript(() => localStorage.setItem('adam.darkMode', 'light'))
  return ctx.newPage()
}

const og = await open(1200, 630, 1, false)
for (const lang of PUBLIC_LANGS) {
  const t = JSON.parse(readFileSync(join(img, '..', '..', 'src', 'locales', `${lang}.json`), 'utf8'))
  await og.goto(`${base}/`, { waitUntil: 'load' })
  await og.evaluate(({ h, house, tag, dir }) => {
    // lang и dir на корне включают запасные шрифты своей письменности и зеркальную вёрстку.
    Object.assign(document.documentElement, { lang: tag, dir })
    document.body.innerHTML = `<div style="width:1200px;height:630px;box-sizing:border-box;display:flex;background:#F4EDDF;color:#2A1F15;font-family:var(--font-serif)">
      <div style="flex:1;padding-block:64px 56px;padding-inline:72px 0;display:flex;flex-direction:column;justify-content:space-between">
        <div style="font-size:${tag === 'zh-Hans' ? 68 : Math.max(h.h1_a.length, h.h1_b.length) > 14 ? 70 : 80}px;line-height:${['ar', 'he', 'yi', 'hi', 'zh'].includes(tag.slice(0, 2)) ? '1.3;font-weight:500' : '1.04;font-weight:500;letter-spacing:-.01em'}">
          <div style="color:#6B1C23">${h.h1_name}</div><div>${h.h1_a}</div><div>${h.h1_b}</div></div>
        <div style="display:flex;align-items:center;gap:22px;font-size:28px;color:#5C4633">
          <img src="/img/crest-320.webp" style="width:104px">${house}</div></div>
      <img src="/img/adam-800.jpg" style="height:566px;width:453px;margin:32px;outline:1px solid #C9A227;outline-offset:7px;object-fit:cover"></div>`
  }, {
    h: t.home, tag: langTag(lang), dir: RTL_LANGS.includes(lang) ? 'rtl' : 'ltr',
    // Служебные слова внутри названия остаются строчными: «La Maison des Groznov».
    house: t.landing.section_house.split(' ').map((w) => (w === 'des' || w === 'των' ? w : w[0].toUpperCase() + w.slice(1))).join(' '),
  })
  await og.evaluate(() => document.fonts.ready)
  await og.waitForTimeout(400)
  await og.screenshot({ path: join(img, `og-${lang}.jpg`), type: 'jpeg', quality: 84 })
}

const wide = await open(1440, 900, 1, false)
await wide.goto(`${base}/`, { waitUntil: 'networkidle' })
await wide.screenshot({ path: join(img, 'shot-wide.jpg'), type: 'jpeg', quality: 80 })
const narrow = await open(390, 844, 2, true)
await narrow.goto(`${base}/`, { waitUntil: 'networkidle' })
await narrow.screenshot({ path: join(img, 'shot-narrow.jpg'), type: 'jpeg', quality: 78 })
await browser.close()
