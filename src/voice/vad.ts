// Слышит, когда человек говорит: громкость против фона комнаты. Без сети и чужих сервисов.
// Чистая логика — проверяется scripts/vad.test.mjs без браузера.

const START_MS = 120 // столько подряд громкого — это речь, а не стук
const BARGE_MS = 320 // перебить Адама труднее: в микрофон попадает его же голос
const HUSH_MS = 750 // столько тишины — человек договорил
const PRE_MS = 350 // начало слова тише порога: берём с запасом до него
const MIN_MS = 250 // короче — кашель
const MAX_MS = 60_000
const FLOOR = 0.0035 // тише этого — тишина в любой комнате

export type VadEvent = { type: 'start' } | { type: 'end'; pcm: Float32Array } | null

export class Vad {
  private readonly rate: number
  private noise = 0.006
  private loud = 0
  private quiet = 0
  private voiced = 0
  private talking = false
  private chunks: Float32Array[] = []
  private ms = 0

  constructor(rate: number) { this.rate = rate }

  /** Адам сейчас говорит — порог выше и дольше. */
  push(block: Float32Array, adamTalks: boolean): VadEvent {
    const dt = (block.length / this.rate) * 1000
    let sum = 0
    for (const x of block) sum += x * x
    const rms = Math.sqrt(sum / block.length)
    const gate = Math.max(FLOOR, this.noise * 2.8) * (adamTalks && !this.talking ? 2.2 : 1)
    const isLoud = rms > gate

    this.chunks.push(block)
    this.ms += dt

    if (!this.talking) {
      // фон привыкает к комнате: вниз быстро, вверх медленно
      if (!isLoud) this.noise += (rms - this.noise) * (rms < this.noise ? 0.2 : 0.03)
      this.loud = isLoud ? this.loud + dt : Math.max(0, this.loud - dt)
      const need = adamTalks ? BARGE_MS : START_MS
      while (this.ms - this.msOf(this.chunks[0]) > PRE_MS + need) this.ms -= this.msOf(this.chunks.shift()!)
      if (this.loud < need) return null
      this.talking = true
      this.voiced = this.loud
      this.quiet = 0
      return { type: 'start' }
    }

    if (isLoud) { this.voiced += dt; this.quiet = 0 } else this.quiet += dt
    if (this.quiet < HUSH_MS && this.ms < MAX_MS) return null
    const enough = this.voiced >= MIN_MS
    // ровный шум, принятый за речь на минуту, — это новый фон, а не слова
    if (this.quiet < HUSH_MS) this.noise = Math.max(this.noise, rms * 0.5)
    const pcm = enough ? this.join() : new Float32Array(0)
    this.reset()
    return { type: 'end', pcm }
  }

  reset(): void {
    this.talking = false
    this.loud = 0
    this.quiet = 0
    this.voiced = 0
    this.chunks = []
    this.ms = 0
  }

  private msOf(b: Float32Array): number { return (b.length / this.rate) * 1000 }

  private join(): Float32Array {
    const out = new Float32Array(this.chunks.reduce((n, c) => n + c.length, 0))
    let at = 0
    for (const c of this.chunks) { out.set(c, at); at += c.length }
    return out
  }
}

/** Отсчёты микрофона → wav 16 кГц моно: ровно то, что просит слух, и впятеро легче. */
export function toWav16k(pcm: Float32Array, rate: number): ArrayBuffer {
  const step = rate / 16000
  const n = Math.floor(pcm.length / step)
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (at: number, s: string): void => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step)
    const b = Math.max(a + 1, Math.floor((i + 1) * step))
    let s = 0
    for (let j = a; j < b; j++) s += pcm[j] ?? 0
    s = Math.max(-1, Math.min(1, s / (b - a)))
    v.setInt16(44 + i * 2, s * 32767, true)
  }
  return buf
}
