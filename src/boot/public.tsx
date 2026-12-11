// Вход публичных страниц: лендинг, цены, юридические документы.
// Чат, react-query и markdown сюда не попадают — гость платит только за то, что видит.
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

import { initI18n } from '../i18n'
import { legalLang, parseLegalPath, parsePublicPath } from '../public/paths'

export async function boot(root: HTMLElement): Promise<void> {
  const legal = parseLegalPath(window.location.pathname)
  if (legal) {
    // Текст документа уже в странице: берём его оттуда, разметку заново не качаем.
    const ready = root.dataset.prerendered === legal ? root.querySelector('#main')?.innerHTML : undefined
    const [{ LegalPage }] = await Promise.all([import('../components/LegalPage'), initI18n(legalLang(legal))])
    const tree = <StrictMode><LegalPage doc={legal} html={ready} /></StrictMode>
    if (ready) { hydrateRoot(root, tree); return }
    root.replaceChildren()
    document.documentElement.classList.remove('not-public')
    createRoot(root).render(tree)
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
