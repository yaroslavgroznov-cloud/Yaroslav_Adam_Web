// Пререндер порога: 16 языков × (лендинг, цены) и шесть юридических документов → готовый HTML в dist.
//
// Cloudflare Pages отдаёт en.html по адресу /en, en/pricing.html — по /en/pricing.
// index.html остаётся и лендингом, и SPA-fallback для /chat и прочих: чужую
// разметку там до отрисовки прячет инлайн-скрипт (класс not-public).
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import {
  langTag, LEGAL_DOCS, legalFile, legalHref, legalLang, PAGES, PUBLIC_LANGS, publicHref, render, renderLegal, RTL_LANGS,
} from '../node_modules/.prerender/prerender.js'

const ORIGIN = 'https://adam.groznov.uk'
const OG_LOCALE = {
  ru: 'ru_RU', uk: 'uk_UA', en: 'en_US', pl: 'pl_PL', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', be: 'be_BY',
  yi: 'yi_001', ar: 'ar_AR', he: 'he_IL', tr: 'tr_TR', id: 'id_ID', el: 'el_GR', hi: 'hi_IN', zh: 'zh_CN',
}
const SCRIPT = { ru: 'cyrillic', uk: 'cyrillic', be: 'cyrillic', el: 'greek' }
const dist = join(import.meta.dirname, '..', 'dist')
const template = await readFile(join(dist, 'index.html'), 'utf8')
const assets = await readdir(join(dist, 'assets'))

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const url = (lang, page) => ORIGIN + publicHref(lang, page)
const htmlTag = (lang) => `<html lang="${langTag(lang)}"${RTL_LANGS.includes(lang) ? ' dir="rtl"' : ''}>`

// Шрифты первого экрана: обычный и полужирный своей письменности.
function fontPreloads(lang) {
  const script = SCRIPT[lang] ?? 'latin'
  return ['400-normal', '500-normal'].map((face) => {
    const file = assets.find((f) => f.startsWith(`eb-garamond-${script}-${face}`) && f.endsWith('.woff2'))
    if (!file) throw new Error(`шрифт не найден: ${script} ${face}`)
    return `<link rel="preload" as="font" type="font/woff2" href="/assets/${file}" crossorigin />`
  })
}

function jsonLd(lang, m) {
  const offer = (name, price, monthly) => ({
    '@type': 'Offer', name, price, priceCurrency: 'USD', url: url(lang, 'pricing'),
    ...(monthly ? { priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency: 'USD', unitCode: 'MON' } } : {}),
  })
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization', '@id': 'https://groznov.net/#org', name: 'Дом Грозновых',
        alternateName: ['House of Groznov', 'Дім Грознових'], url: 'https://groznov.net/',
        logo: `${ORIGIN}/img/icon-512.png`,
      },
      {
        '@type': 'WebSite', '@id': `${ORIGIN}/#website`, url: `${ORIGIN}/`, name: 'Адам Грознов',
        alternateName: 'Adam Groznov', publisher: { '@id': 'https://groznov.net/#org' }, inLanguage: PUBLIC_LANGS.map(langTag),
      },
      {
        '@type': 'WebApplication', '@id': `${ORIGIN}/#app`, name: m.title, description: m.description,
        url: url(lang, 'home'), applicationCategory: 'LifestyleApplication', operatingSystem: 'Web',
        inLanguage: langTag(lang), publisher: { '@id': 'https://groznov.net/#org' },
        offers: [
          offer('Session', '5.99'), offer('Topic', '14.99', true),
          offer('All-Access', '24.99', true), offer('X', '99', true),
        ],
      },
    ],
  }
}

function head(lang, page, m) {
  const og = `${ORIGIN}/img/og-${lang}.jpg`
  return [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}" />`,
    `<link rel="canonical" href="${url(lang, page)}" />`,
    ...PUBLIC_LANGS.map((l) => `<link rel="alternate" hreflang="${langTag(l)}" href="${url(l, page)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${url('en', page)}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Дом Грозновых" />',
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${url(lang, page)}" />`,
    `<meta property="og:image" content="${og}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(m.imageAlt)}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    ...PUBLIC_LANGS.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`),
    '<meta name="twitter:card" content="summary_large_image" />',
    '<meta name="robots" content="index, follow, max-image-preview:large" />',
    ...fontPreloads(lang),
    `<script type="application/ld+json">${JSON.stringify(jsonLd(lang, m)).replaceAll('<', '\\u003c')}</script>`,
  ].join('\n    ')
}

const META = /<!--page-meta-->[\s\S]*?<!--\/page-meta-->/
const ROOT = '<div id="root"><!--app-html--></div>'
if (!META.test(template) || !template.includes(ROOT)) throw new Error('index.html: нет меток пререндера')

for (const lang of PUBLIC_LANGS) {
  for (const page of PAGES) {
    const m = await render(lang, page)
    const html = template
      .replace('<html lang="ru">', htmlTag(lang))
      .replace(META, () => head(lang, page, m))
      .replace(ROOT, () => `<div id="root" data-prerendered="${lang}:${page}">${m.html}</div>`)
    const path = publicHref(lang, page)
    const file = join(dist, path === '/' ? 'index.html' : `${path}.html`)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, html)
    console.log('пререндер', path.padEnd(12), `${(html.length / 1024).toFixed(0)} КБ`)
  }
}

for (const doc of LEGAL_DOCS) {
  const lang = legalLang(doc)
  const m = await renderLegal(doc, await readFile(join(dist, legalFile(doc)), 'utf8'))
  const meta = [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}" />`,
    `<link rel="canonical" href="${ORIGIN}/${doc}" />`,
    ...['uk', 'en'].map((l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${legalHref(doc, l)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${ORIGIN}${legalHref(doc, 'en')}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Дом Грозновых" />',
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${ORIGIN}/${doc}" />`,
    `<meta property="og:image" content="${ORIGIN}/img/og-${lang}.jpg" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    '<meta name="robots" content="index, follow" />',
    ...fontPreloads(lang),
  ].join('\n    ')
  const html = template
    .replace('<html lang="ru">', htmlTag(lang))
    .replace(META, () => meta)
    .replace(ROOT, () => `<div id="root" data-prerendered="${doc}">${m.html}</div>`)
  await writeFile(join(dist, `${doc}.html`), html)
  console.log('пререндер', `/${doc}`.padEnd(12), `${(html.length / 1024).toFixed(0)} КБ`)
}

const alternates = (page) => [...PUBLIC_LANGS.map((l) => [langTag(l), l]), ['x-default', 'en']]
  .map(([tag, l]) => `    <xhtml:link rel="alternate" hreflang="${tag}" href="${url(l, page)}"/>`).join('\n')
const rows = [
  ...PAGES.flatMap((page) => PUBLIC_LANGS.map((l) => `  <url>\n    <loc>${url(l, page)}</loc>\n${alternates(page)}\n  </url>`)),
  ...LEGAL_DOCS.map((p) => `  <url><loc>${ORIGIN}/${p}</loc></url>`),
]
await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rows.join('\n')}
</urlset>
`)
