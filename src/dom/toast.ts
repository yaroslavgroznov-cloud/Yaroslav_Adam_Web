// Одна строка-ответ Дома внизу экрана. Показать можно из любого места.
import { useSyncExternalStore } from 'react'

let current = ''
let timer = 0
const listeners = new Set<() => void>()
const set = (text: string): void => { current = text; for (const l of listeners) l() }

export function toast(text: string): void {
  window.clearTimeout(timer)
  set(text)
  timer = window.setTimeout(() => set(''), Math.max(4000, text.length * 70))
}

export function useToast(): string {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => current,
  )
}
