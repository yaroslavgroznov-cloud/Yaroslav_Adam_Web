// Вход публичных страниц: лендинг, цены, юридические документы.
// Чат, react-query и markdown сюда не попадают — гость платит только за то, что видит.
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

import { initI18n } from '../i18n'
import { parseLegalPath, parsePublicPath } from '../public/paths'

async function legalLang(): Promise<string> {
  let stored: string | null = null
  try { stored = window.localStorage.getItem('adam.uiLang') } catch { /* приватный режим */ }
  const l = (stored ?? navigator.language).slice(0, 2)
  return ['ru', 'uk', 'en', 'pl', 'de'].includes(l) ? l : 'en'
}

export async function boot(root: HTMLElement): Promise<void> {
  const legal = parseLegalPath(window.location.pathname)
  if (legal) {
    const [{ LegalPage }] = await Promise.all([
      import('../components/LegalPage'), initI18n(await legalLang()),
    ])
    root.replaceChildren()
    document.documentElement.classList.remove('not-public')
    createRoot(root).render(<StrictMode><LegalPage doc={legal} /></StrictMode>)
    return
  }

  const { lang, page } = parsePublicPath(window.location.pathname) ?? { lang: 'ru', page: 'home' }
  const [Page] = await Promise.all([
    page === 'pricing'
      ? import('../components/PricingPage').then((m) => m.PricingPage)
      : import('../components/LandingPage').then((m) => m.LandingPage),
    initI18n(lang),
  ])
  const tree = <StrictMode><Page lang={lang} /></StrictMode>
  // Гидратируем, только если сервер отдал пререндер именно этой страницы.
  if (root.dataset.prerendered === `${lang}:${page}`) {
    hydrateRoot(root, tree)
  } else {
    root.replaceChildren()
    createRoot(root).render(tree)
  }
}
