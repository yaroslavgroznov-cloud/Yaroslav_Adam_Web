/* eslint-disable react-refresh/only-export-components -- серверный файл сборки, горячей перезагрузки у него нет */
// Серверная половина пререндера: отдаёт HTML и мета одной публичной страницы.
// Зовёт scripts/prerender.mjs после сборки; в браузер этот файл не попадает.
import { StrictMode } from 'react'
import i18next, { type ResourceKey } from 'i18next'
import { renderToString } from 'react-dom/server'
import { I18nextProvider, initReactI18next } from 'react-i18next'

import { LandingPage } from '../components/LandingPage'
import { PricingPage } from '../components/PricingPage'
import { PUBLIC_LANGS, publicHref, type PublicLang, type PublicPage } from '../public/paths'

const dict = import.meta.glob('../locales/{ru,uk,en,pl,de}.json', { query: '?public', eager: true, import: 'default' }) as Record<string, ResourceKey>

export { PUBLIC_LANGS, publicHref }
export const PAGES: PublicPage[] = ['home', 'pricing']

export async function render(lang: PublicLang, page: PublicPage): Promise<{
  html: string; title: string; description: string; imageAlt: string
}> {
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
  const Page = page === 'pricing' ? PricingPage : LandingPage
  const html = renderToString(
    <StrictMode><I18nextProvider i18n={i18n}><Page lang={lang} /></I18nextProvider></StrictMode>,
  )
  const p = page === 'pricing' ? 'home.price_meta' : 'home.meta'
  return { html, title: i18n.t(`${p}_title`), description: i18n.t(`${p}_desc`), imageAlt: i18n.t('home.portrait_alt') }
}
