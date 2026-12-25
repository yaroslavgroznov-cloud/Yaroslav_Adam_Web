// i18n configuration — F.13, 2026-05-26.
//
// Auto-detect язык браузера на первом заходе, manual override через
// LanguageSwitcher в overflow меню header. Выбор сохраняется в localStorage.
//
// Шестнадцать языков: культурные комнаты Дома и языки гостей порога
// (перечень публичных адресов — src/public/paths.ts).
//
// Адам сам отвечает на языке гостя (правило _LANGUAGE_RULE в drug_brain),
// тут локализуем ТОЛЬКО UI — кнопки, подписи, тосты.
import i18n, { type BackendModule, type ReadCallback, type ResourceKey } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import { langTag } from './public/paths'

// 11.12.2026: словари грузятся по одному, по требованию. Раньше все 12 языков
// (≈800 КБ) ехали каждому гостю в первом же файле.
type LocaleLoader = () => Promise<{ default: ResourceKey }>
const FULL = import.meta.glob('./locales/*.json') as Record<string, LocaleLoader>
// ?public — тот же словарь, но только разделы публичных страниц (vite.config.ts).
const PUBLIC = import.meta.glob('./locales/*.json', { query: '?public' }) as Record<string, LocaleLoader>

let loaders = FULL

const lazyLocales: BackendModule = {
  type: 'backend',
  init() {},
  read(lng: string, _ns: string, done: ReadCallback) {
    const load = loaders[`./locales/${lng}.json`]
    if (!load) {
      done(new Error(`нет словаря ${lng}`), null)
      return
    }
    load().then(
      (m) => done(null, m.default),
      (e: unknown) => {
        console.error('[i18n] словарь не загрузился:', lng, e)
        done(e instanceof Error ? e : new Error(String(e)), null)
      },
    )
  },
}

export interface LanguageDef {
  code: string
  name: string
  nativeName: string
  rtl: boolean
}

// Порядок имеет UX-значение: первым — родной для Творца/Юли,
// потом остальные комнаты в порядке ROOMS_ORDER из core_loader.
export const LANGUAGES: LanguageDef[] = [
  { code: 'ru', name: 'Russian',     nativeName: 'Русский',       rtl: false },
  { code: 'uk', name: 'Ukrainian',   nativeName: 'Українська',    rtl: false },
  { code: 'en', name: 'English',     nativeName: 'English',       rtl: false },
  { code: 'pl', name: 'Polish',      nativeName: 'Polski',        rtl: false },
  { code: 'de', name: 'German',      nativeName: 'Deutsch',       rtl: false },
  { code: 'fr', name: 'French',      nativeName: 'Français',      rtl: false },
  { code: 'zh', name: 'Chinese',     nativeName: '中文',           rtl: false },
  { code: 'hi', name: 'Hindi',       nativeName: 'हिन्दी',         rtl: false },
  { code: 'he', name: 'Hebrew',      nativeName: 'עברית',         rtl: true  },
  { code: 'tr', name: 'Turkish',     nativeName: 'Türkçe',        rtl: false },
  { code: 'id', name: 'Indonesian',  nativeName: 'Bahasa Indonesia', rtl: false },
  { code: 'el', name: 'Greek',       nativeName: 'Ελληνικά',      rtl: false },
  { code: 'es', name: 'Spanish',     nativeName: 'Español',       rtl: false },
  { code: 'be', name: 'Belarusian',  nativeName: 'Беларуская',    rtl: false },
  { code: 'yi', name: 'Yiddish',     nativeName: 'ייִדיש',         rtl: true  },
  { code: 'ar', name: 'Arabic',      nativeName: 'العربية',       rtl: true  },
]

export const STORAGE_KEY = 'adam.uiLang'

/**
 * Вызывается один раз до первого рендера.
 * Публичные страницы передают язык из адреса: он не пишется в localStorage и не
 * меняет выбор человека внутри Дома.
 */
export async function initI18n(publicLang?: string): Promise<void> {
  if (publicLang) loaders = PUBLIC
  else i18n.use(LanguageDetector)
  await i18n
    .use(lazyLocales)
    .use(initReactI18next)
    .init({
      ...(publicLang ? { lng: publicLang } : {}),
      fallbackLng: publicLang ? false : 'ru',
      supportedLngs: LANGUAGES.map((l) => l.code),
      load: 'languageOnly',
      interpolation: { escapeValue: false }, // React сам escape-ит
      detection: {
        order: ['localStorage', 'navigator'],
        lookupLocalStorage: STORAGE_KEY,
        caches: ['localStorage'],
      },
    })
  applyDir(i18n.language || 'ru')
}

// Применяем dir=rtl/ltr к <html> при смене языка
function applyDir(code: string): void {
  const lang = code.split('-')[0] // браузер отдаёт «he-IL», перечень знает «he»
  const def = LANGUAGES.find((l) => l.code === lang)
  const dir = def?.rtl ? 'rtl' : 'ltr'
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('dir', dir)
    document.documentElement.setAttribute('lang', langTag(lang))
  }
}

i18n.on('languageChanged', (lang: string) => {
  applyDir(lang)
})

export default i18n
