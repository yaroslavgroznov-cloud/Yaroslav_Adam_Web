// Навигация внутри Дома без перезагрузки страницы. Адрес — единственная правда:
// экран, открытая беседа и фильтры читаются из него, «назад» браузера работает.
import { useEffect, useSyncExternalStore } from 'react'

import { parseLegalPath, parsePublicPath, PUBLIC_LANGS } from '../public/paths'

const listeners = new Set<() => void>()
const notify = (): void => { for (const l of listeners) l() }

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  window.addEventListener('popstate', cb)
  return () => { listeners.delete(cb); window.removeEventListener('popstate', cb) }
}

/** Перейти по адресу. Порог (лендинг, цены, документы) — другой вход, туда целиком. */
export function go(href: string, opts: { replace?: boolean } = {}): void {
  const url = new URL(href, window.location.origin)
  if (url.origin !== window.location.origin || parsePublicPath(url.pathname) || parseLegalPath(url.pathname)) {
    window.location.assign(url.href)
    return
  }
  const samePage = url.pathname === window.location.pathname
  window.history[opts.replace ? 'replaceState' : 'pushState']({}, '', url)
  notify()
  if (!samePage) {
    window.scrollTo(0, 0)
    // Экранный диктор и клавиатура начинают с содержимого новой страницы.
    requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }))
  }
}

/** Текущий адрес: путь вместе с параметрами. */
export function useUrl(): URL {
  return new URL(useSyncExternalStore(subscribe, () => window.location.href))
}

/** Обычные <a href="/…"> открываем на месте; новая вкладка, Ctrl и скачивание — как всегда. */
export function useLinks(): void {
  useEffect(() => {
    const onClick = (e: MouseEvent): void => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a')
      const href = a?.getAttribute('href')
      if (!a || !href?.startsWith('/') || href.startsWith('//') || a.target === '_blank' || a.hasAttribute('download')) return
      e.preventDefault()
      go(href)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
}

const SLUG = /^[a-z0-9_-]{1,64}$/i
// Куда можно вернуть человека после входа. Чужой адрес сюда не попадёт.
const RETURN_OK = new RegExp(`^/(?:(?:${PUBLIC_LANGS.join('|')})/)?(?:pricing|chat|cabinets|songs|put|tasks|archive|stol|rod|model)(?:[/?#]|$)`)

/** Письма и порог ведут в /chat с поручением в параметрах: кабинет, заявка, возврат. */
export function entryRedirect(url: URL): string | null {
  if (!url.pathname.startsWith('/chat')) return null
  const back = url.searchParams.get('return')
  if (back && RETURN_OK.test(back)) return back
  const cabinet = url.searchParams.get('cabinet')
  if (cabinet && SLUG.test(cabinet)) return `/cabinets/${cabinet}`
  const request = url.searchParams.get('request_cabinet')
  if (request && SLUG.test(request)) return `/cabinets?request=${request}`
  return null
}
