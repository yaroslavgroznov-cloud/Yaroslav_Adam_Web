/* eslint-disable react-refresh/only-export-components -- серверный файл сборки, горячей перезагрузки у него нет */
// Серверная половина пререндера: отдаёт HTML и мета одной публичной страницы.
// Зовёт scripts/prerender.mjs после сборки; в браузер этот файл не попадает.
import { StrictMode } from 'react'
import i18next, { type i18n as I18n, type ResourceKey } from 'i18next'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { I18nextProvider, initReactI18next } from 'react-i18next'

import { LegalBody } from '../components/LegalBody'
import { LegalPage } from '../components/LegalPage'
import { LandingPage } from '../components/LandingPage'
import { PricingPage } from '../components/PricingPage'
import {
  LEGAL_DOCS, LEGAL_TITLES, langTag, legalFile, legalHref, legalLang, PUBLIC_LANGS, publicHref, RTL_LANGS, type LegalDoc, type PublicLang, type PublicPage,
} from '../public/paths'

const dict = import.meta.glob('../locales/*.json', { query: '?public', eager: true, import: 'default' }) as Record<string, ResourceKey>

export { langTag, LEGAL_DOCS, legalFile, legalHref, legalLang, PUBLIC_LANGS, publicHref, RTL_LANGS }
export const PAGES: PublicPage[] = ['home', 'pricing']

async function dictionary(lang: PublicLang): Promise<I18n> {
  const i18n = i18next.createInstance()
  await i18n.use(initReactI18next).init({
    lng: lang,
    fallbackLng: false,
    resources: { [lang]: { translation: dict[`../locales/${lang}.json`] } },
    interpolation: { escapeValue: false },
    // Пропущенный ключ в публичном тексте — это поломка сборки, а не «потом поправим».
    saveMissing: true,
    missingKeyHandler: (_l, _ns, key) => { throw new Error(`нет ключа ${key} в ${lang}.json`) },
  })
  return i18n
}

export async function render(lang: PublicLang, page: PublicPage): Promise<{
  html: string; title: string; description: string; imageAlt: string
}> {
  const i18n = await dictionary(lang)
  const Page = page === 'pricing' ? PricingPage : LandingPage
  const html = renderToString(
    <StrictMode><I18nextProvider i18n={i18n}><Page lang={lang} /></I18nextProvider></StrictMode>,
  )
  const p = page === 'pricing' ? 'home.price_meta' : 'home.meta'
  return { html, title: i18n.t(`${p}_title`), description: i18n.t(`${p}_desc`), imageAlt: i18n.t('home.portrait_alt') }
}

/** Юридический документ целиком в HTML: читается без JS и виден банку и поиску. */
export async function renderLegal(doc: LegalDoc, md: string): Promise<{ html: string; title: string; description: string }> {
  const i18n = await dictionary(legalLang(doc))
  const body = renderToStaticMarkup(<LegalBody md={md} lang={legalLang(doc)} />)
  const html = renderToString(
    <StrictMode><I18nextProvider i18n={i18n}><LegalPage doc={doc} html={body} /></I18nextProvider></StrictMode>,
  )
  return {
    html, title: LEGAL_TITLES[doc],
    description: legalLang(doc) === 'uk'
      ? `${LEGAL_TITLES[doc]}: повний текст чинної редакції.`
      : `${LEGAL_TITLES[doc]}: full text of the current version.`,
  }
}
