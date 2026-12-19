// One silent greeting per mount. Keep the original image for reduced motion,
// data saving, unsupported codecs or denied autoplay.
export function greet(video: HTMLVideoElement) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const device = navigator as Navigator & {connection?: {saveData?: boolean}}
  if (device.connection?.saveData || !('IntersectionObserver' in window)) return
  let visible = false
  const sync = () => {
    if (motion.matches || !visible || document.hidden) {
      video.pause()
      if (motion.matches) video.style.opacity = '0'
      return
    }
    if (video.ended) return
    video.muted = true
    if (!video.hasAttribute('src')) video.src = video.dataset.clip!
    void video.play().catch(() => { video.style.opacity = '0' })
  }
  const show = () => { if (!motion.matches) video.style.opacity = '1' }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .45
    sync()
  }, {threshold: [0, .45]})
  video.addEventListener('playing', show)
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  observer.observe(video)
  return () => {
    observer.disconnect()
    document.removeEventListener('visibilitychange', sync)
    motion.removeEventListener('change', sync)
    video.removeEventListener('playing', show)
    video.pause()
  }
}
