// API клиент для /voice/*: слух и речь Адама живут в Доме, чужих сервисов в канале нет (20.12.2026).
import { BASE, jsonOrError, toApiError } from './http'

export interface VoiceTurn {
  role: 'user' | 'assistant'
  content: string
}

/** Голоса Адама; список держит бэкенд (GOLOSA), порядок = «Голос 1, 2, 3». */
export const VOICES = ['adam', 'adam2', 'adam3'] as const
export type VoiceName = (typeof VOICES)[number]

export type VoiceEvent =
  | { t: 'heard'; text: string }
  | { t: 'say'; text: string; audio: string | null }
  | { t: 'done' }
  | { t: 'error'; code: string }

/** Допуск до микрофона: подписка, объём, кабинет. Отказ — ApiError с причиной. */
export async function voiceSessionCreate(opts: { cabinet_session_id?: number } = {}): Promise<void> {
  const res = await fetch(`${BASE}/voice/session`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts),
  })
  await jsonOrError(res)
}

/** Один ход: сказанное уходит звуком, ответ приходит строками NDJSON по мере готовности. */
export async function* voiceTurn(
  wav: ArrayBuffer,
  opts: { voice: VoiceName; cabinet_session_id?: number; history?: VoiceTurn[]; signal?: AbortSignal },
): AsyncGenerator<VoiceEvent> {
  const form = new FormData()
  form.append('audio', new Blob([wav], { type: 'audio/wav' }), 'rech.wav')
  form.append('golos', opts.voice)
  if (opts.cabinet_session_id !== undefined) {
    form.append('cabinet_session_id', String(opts.cabinet_session_id))
    form.append('istoriya', JSON.stringify((opts.history ?? []).slice(-20)))
  }
  const res = await fetch(`${BASE}/voice/turn`, { method: 'POST', credentials: 'include', body: form, signal: opts.signal })
  if (!res.ok) throw await toApiError(res)
  if (!res.body) throw new Error('voice: пустой ответ')
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  let finished = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += value
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const l of lines) {
      if (!l.trim()) continue
      const ev = JSON.parse(l) as VoiceEvent
      if (ev.t === 'done' || ev.t === 'error') finished = true
      yield ev
    }
  }
  if (!finished) throw new Error('voice: ответ оборвался')
}
