// Публичные адреса: язык живёт в пути (/en, /en/pricing), русский — в корне.
// Те же правила повторяет инлайн-скрипт в index.html — правишь здесь, правь и там.
export const PUBLIC_LANGS = ['ru', 'uk', 'en', 'pl', 'de', 'fr', 'es', 'be', 'yi', 'ar', 'he', 'tr', 'id', 'el', 'hi', 'zh'] as const
export type PublicLang = (typeof PUBLIC_LANGS)[number]
export type PublicPage = 'home' | 'pricing'

export const LANG_NAMES: Record<PublicLang, string> = {
  ru: 'Русский', uk: 'Українська', en: 'English', pl: 'Polski', de: 'Deutsch', fr: 'Français',
  es: 'Español', be: 'Беларуская', yi: 'ייִדיש', ar: 'العربية', he: 'עברית', tr: 'Türkçe',
  id: 'Bahasa Indonesia', el: 'Ελληνικά', hi: 'हिन्दी', zh: '中文',
}

/** Языки с письмом справа налево. */
export const RTL_LANGS: readonly string[] = ['ar', 'he', 'yi']

/** BCP-47 для атрибутов lang и hreflang: у китайского называется письменность. */
export const langTag = (lang: string): string => (lang === 'zh' ? 'zh-Hans' : lang)

export function publicHref(lang: PublicLang, page: PublicPage): string {
  const prefix = lang === 'ru' ? '' : `/${lang}`
  return page === 'pricing' ? `${prefix}/pricing` : prefix || '/'
}

export function parsePublicPath(pathname: string): { lang: PublicLang; page: PublicPage } | null {
  const p = pathname.replace(/\/+$/, '') || '/'
  if (p === '/' || p.startsWith('/welcome')) return { lang: 'ru', page: 'home' }
  if (p === '/pricing') return { lang: 'ru', page: 'pricing' }
  const m = /^\/([a-z]{2})(\/pricing)?$/.exec(p)
  // Русский живёт только в корне: /ru адресом не является.
  const lang = PUBLIC_LANGS.find((l) => l !== 'ru' && l === m?.[1])
  return m && lang ? { lang, page: m[2] ? 'pricing' : 'home' } : null
}

export type LegalDoc = 'terms' | 'terms-en' | 'privacy' | 'privacy-en' | 'refund' | 'refund-en'

export const LEGAL_DOCS: LegalDoc[] = ['terms', 'terms-en', 'privacy', 'privacy-en', 'refund', 'refund-en']

export const LEGAL_TITLES: Record<LegalDoc, string> = {
  terms: 'Договір Оферти — Адам Грознов',
  'terms-en': 'Terms of Service — Adam Groznov',
  privacy: 'Політика конфіденційності — Адам Грознов',
  'privacy-en': 'Privacy Policy — Adam Groznov',
  refund: 'Умови повернення коштів — Адам Грознов',
  'refund-en': 'Refund Policy — Adam Groznov',
}

export const legalLang = (doc: LegalDoc): 'uk' | 'en' => (doc.endsWith('-en') ? 'en' : 'uk')

/** Тот же документ на другом языке: их два, украинский и английский. */
export const legalHref = (doc: LegalDoc, lang: PublicLang): string => `/${doc.replace('-en', '')}${lang === 'en' ? '-en' : ''}`

export const legalFile = (doc: LegalDoc): string => `/legal/${doc.replace('-en', '')}-${legalLang(doc)}.md`

export function parseLegalPath(pathname: string): LegalDoc | null {
  const m = /^\/(terms|privacy|refund)(-en)?/.exec(pathname)
  return m ? ((m[1] + (m[2] ?? '')) as LegalDoc) : null
}
