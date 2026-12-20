// Разговор: микрофон слушает всё время, ход уходит в Дом, ответ звучит по предложениям.
// Заговорил человек — Адам замолкает, как живой собеседник.
import { voiceTurn, type VoiceName, type VoiceTurn } from '../api/voice'
import { Vad, toWav16k } from './vad'

export type CallState = 'listening' | 'hearing' | 'thinking' | 'speaking'

export interface CallHooks {
  state: (s: CallState) => void
  /** Строка на экран: сказанное человеком или фраза Адама. */
  line: (role: VoiceTurn['role'], text: string, fresh: boolean) => void
  /** Ход не удался; разговор продолжается, если closed ложно. */
  trouble: (e: unknown) => void
}

export class Call {
  private readonly ctx: AudioContext
  private readonly hooks: CallHooks
  private readonly voice: VoiceName
  private readonly cabinet?: number
  private mic?: MediaStream
  private node?: AudioWorkletNode
  private vad: Vad
  private turn?: AbortController
  private playing = new Set<AudioBufferSourceNode>()
  private playAt = 0
  private history: VoiceTurn[] = []
  private hearing = false
  private closed = false

  /** Создавать прямо в обработчике щелчка: иначе iPhone не даст звука. */
  constructor(hooks: CallHooks, voice: VoiceName, cabinet?: number) {
    this.hooks = hooks
    this.voice = voice
    this.cabinet = cabinet
    this.ctx = new AudioContext()
    void this.ctx.resume()
    this.vad = new Vad(this.ctx.sampleRate)
  }

  async open(): Promise<void> {
    const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    })
    if (this.closed) { mic.getTracks().forEach((t) => t.stop()); return }
    this.mic = mic
    await this.ctx.audioWorklet.addModule('/golos-worklet.js')
    if (this.closed) return
    this.node = new AudioWorkletNode(this.ctx, 'golos-mikrofon', { numberOfOutputs: 0 })
    this.node.port.onmessage = (ev: MessageEvent<Float32Array>) => this.block(ev.data)
    this.ctx.createMediaStreamSource(mic).connect(this.node)
    this.hooks.state('listening')
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.hush()
    this.mic?.getTracks().forEach((t) => t.stop())
    this.node?.port.close()
    void this.ctx.close()
  }

  private block(b: Float32Array): void {
    if (this.closed) return
    const ev = this.vad.push(b, this.playing.size > 0)
    if (!ev) return
    if (ev.type === 'start') {
      this.hearing = true
      this.hush()
      this.hooks.state('hearing')
      return
    }
    this.hearing = false
    if (ev.pcm.length) void this.say(ev.pcm)
    else this.hooks.state('listening')
  }

  /** Замолчать и забыть недосказанное. */
  private hush(): void {
    this.turn?.abort()
    this.turn = undefined
    for (const s of this.playing) { s.onended = null; s.stop() }
    this.playing.clear()
    this.playAt = 0
  }

  private async say(pcm: Float32Array): Promise<void> {
    const turn = new AbortController()
    this.turn = turn
    this.hooks.state('thinking')
    let first = true
    const reply: string[] = []
    const remember = (): void => {
      if (reply.length) this.history.push({ role: 'assistant', content: reply.join(' ') })
      reply.length = 0
    }
    try {
      const wav = toWav16k(pcm, this.ctx.sampleRate)
      for await (const ev of voiceTurn(wav, { voice: this.voice, cabinet_session_id: this.cabinet, history: this.history, signal: turn.signal })) {
        if (turn.signal.aborted) break
        if (ev.t === 'heard' && ev.text) {
          this.history.push({ role: 'user', content: ev.text })
          this.hooks.line('user', ev.text, true)
        } else if (ev.t === 'say') {
          if (ev.audio) await this.play(ev.audio, turn.signal)
          if (turn.signal.aborted) break
          reply.push(ev.text)
          this.hooks.line('assistant', ev.text, first)
          first = false
        } else if (ev.t === 'error') throw new Error(`voice: ${ev.code}`)
      }
    } catch (e) {
      if (!turn.signal.aborted && !this.closed) this.hooks.trouble(e)
    } finally {
      remember()
      if (this.turn === turn) this.turn = undefined
      this.settle()
    }
  }

  private async play(mp3: string, signal: AbortSignal): Promise<void> {
    const raw = Uint8Array.from(atob(mp3), (c) => c.charCodeAt(0))
    const buf = await this.ctx.decodeAudioData(raw.buffer)
    if (signal.aborted || this.closed) return
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.connect(this.ctx.destination)
    this.playAt = Math.max(this.playAt, this.ctx.currentTime + 0.03)
    src.start(this.playAt)
    this.playAt += buf.duration + 0.15 // вдох между фразами
    this.playing.add(src)
    src.onended = () => { this.playing.delete(src); this.settle() }
    this.hooks.state('speaking')
  }

  /** Всё сказано и ход закончен — снова слушаем. */
  private settle(): void {
    if (this.closed || this.hearing || this.playing.size) return
    this.hooks.state(this.turn ? 'thinking' : 'listening')
  }
}
