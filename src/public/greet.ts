// Loop only while visible. Keep the original image for reduced motion,
// data saving, unsupported codecs or denied autoplay.
export function greet(video: HTMLVideoElement) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const device = navigator as Navigator & {connection?: {saveData?: boolean}}
  if (device.connection?.saveData || !('IntersectionObserver' in window)) return
  let visible = false
  let stopped = false
  const control = video.parentElement!.querySelector<HTMLButtonElement>('.portrait-toggle')!
  const labels: Record<string,string[]> = {
    ru: ['Остановить анимацию портрета', 'Оживить портрет'],
    uk: ['Зупинити анімацію портрета', 'Оживити портрет'],
    en: ['Pause portrait animation', 'Resume portrait animation'],
    de: ['Porträtanimation pausieren', 'Porträtanimation fortsetzen'],
    pl: ['Wstrzymaj animację portretu', 'Wznów animację portretu'],
  }
  const update = () => {
    const names = labels[document.documentElement.lang.split('-')[0]] ?? labels.en
    control.textContent = stopped ? '▶' : 'Ⅱ'
    control.title = names[Number(stopped)]
    control.setAttribute('aria-label', control.title)
  }
  const sync = () => {
    if (motion.matches || stopped || !visible || document.hidden) {
      video.pause()
      if (motion.matches) {
        video.style.opacity = '0'
        control.hidden = true
        stopped = false
      }
      return
    }
    video.muted = true
    if (!video.hasAttribute('src')) video.src = video.dataset.clip!
    void video.play().catch(error => {
      if (error.name !== 'AbortError') {
        video.style.opacity = '0'
        control.hidden = true
      }
    })
  }
  const show = () => {
    if (motion.matches) return
    video.style.opacity = '1'
    update()
    control.hidden = false
  }
  const toggle = () => {
    stopped = !stopped
    update()
    sync()
  }
  control.addEventListener('click', toggle)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  video.addEventListener('playing', show)
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  observer.observe(video)
  return () => {
    observer.disconnect()
    control.removeEventListener('click', toggle)
    document.removeEventListener('visibilitychange', sync)
    motion.removeEventListener('change', sync)
    video.removeEventListener('playing', show)
    video.pause()
  }
}
