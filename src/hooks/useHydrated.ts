// useHydrated — false в пререндере и при гидратации, true сразу после неё.
// Всё, что зависит от часов, localStorage и устройства, показывается через него:
// иначе разметка разойдётся с пререндером и React перерисует страницу целиком.
import { useSyncExternalStore } from 'react'

const noSubscribe = (): (() => void) => () => {}

export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false)
}
