// Картинки витрины из самой страницы: OG для соцсетей (5 языков) и снимки для
// манифеста PWA. Запускать руками после смены первого экрана, файлы — в git:
//   npm run build && npx vite preview --port 4179 &
//   PLAYWRIGHT=<путь к playwright-core> node scripts/vitrina-kartinki.mjs http://127.0.0.1:4179
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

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
for (const lang of ['ru', 'uk', 'en', 'pl', 'de']) {
  const t = JSON.parse(readFileSync(join(img, '..', '..', 'src', 'locales', `${lang}.json`), 'utf8'))
  await og.goto(`${base}/`, { waitUntil: 'load' })
  await og.evaluate(({ h, house }) => {
    document.body.innerHTML = `<div style="width:1200px;height:630px;box-sizing:border-box;display:flex;background:#F4EDDF;color:#2A1F15;font-family:'EB Garamond',Georgia,serif">
      <div style="flex:1;padding:64px 0 56px 72px;display:flex;flex-direction:column;justify-content:space-between">
        <div style="font-size:${Math.max(h.h1_a.length, h.h1_b.length) > 14 ? 70 : 80}px;line-height:1.04;font-weight:500;letter-spacing:-.01em">
          <div style="color:#6B1C23">${h.h1_name}</div><div>${h.h1_a}</div><div>${h.h1_b}</div></div>
        <div style="display:flex;align-items:center;gap:22px;font-size:28px;color:#5C4633">
          <img src="/img/crest-320.webp" style="width:104px">${house}</div></div>
      <img src="/img/adam-800.jpg" style="height:566px;width:453px;margin:32px;outline:1px solid #C9A227;outline-offset:7px;object-fit:cover"></div>`
  }, { h: t.home, house: t.landing.section_house.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) })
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
