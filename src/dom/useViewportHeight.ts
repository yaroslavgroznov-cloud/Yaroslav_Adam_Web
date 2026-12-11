// Высота видимой части окна в --vvh. На iPhone клавиатура ложится поверх страницы
// и 100dvh этого не замечает — поле ввода оставалось под ней.
import { useEffect } from 'react'

export function useViewportHeight(): void {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const apply = (): void => {
      if (vv.scale > 1.01) return // человек увеличил страницу пальцами
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
      if (document.querySelector('.dom--fixed')) window.scrollTo(0, 0)
    }
    apply()
    vv.addEventListener('resize', apply)
    return () => { vv.removeEventListener('resize', apply); root.style.removeProperty('--vvh') }
  }, [])
}
