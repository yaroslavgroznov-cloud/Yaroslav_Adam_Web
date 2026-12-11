// Публичные адреса: язык живёт в пути (/en, /en/pricing), русский — в корне.
// Те же правила повторяет инлайн-скрипт в index.html — правишь здесь, правь и там.
export const PUBLIC_LANGS = ['ru', 'uk', 'en', 'pl', 'de'] as const
export type PublicLang = (typeof PUBLIC_LANGS)[number]
export type PublicPage = 'home' | 'pricing'

export const LANG_NAMES: Record<PublicLang, string> = {
  ru: 'Русский', uk: 'Українська', en: 'English', pl: 'Polski', de: 'Deutsch',
}

export function publicHref(lang: PublicLang, page: PublicPage): string {
  const prefix = lang === 'ru' ? '' : `/${lang}`
  return page === 'pricing' ? `${prefix}/pricing` : prefix || '/'
}

export function parsePublicPath(pathname: string): { lang: PublicLang; page: PublicPage } | null {
  const p = pathname.replace(/\/+$/, '') || '/'
  if (p === '/' || p.startsWith('/welcome')) return { lang: 'ru', page: 'home' }
  if (p === '/pricing') return { lang: 'ru', page: 'pricing' }
  const m = /^\/(uk|en|pl|de)(\/pricing)?$/.exec(p)
  return m ? { lang: m[1] as PublicLang, page: m[2] ? 'pricing' : 'home' } : null
}

export type LegalDoc = 'terms' | 'terms-en' | 'privacy' | 'privacy-en' | 'refund' | 'refund-en'

export function parseLegalPath(pathname: string): LegalDoc | null {
  const m = /^\/(terms|privacy|refund)(-en)?/.exec(pathname)
  return m ? ((m[1] + (m[2] ?? '')) as LegalDoc) : null
}
