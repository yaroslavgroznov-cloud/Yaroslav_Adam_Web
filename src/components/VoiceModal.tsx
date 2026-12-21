// Голос с Адамом. С 20.12.2026 слух, мысль и речь ведёт Дом: браузер отдаёт сказанное своему
// бэкенду и получает ответ голосом — без OpenAI, WebRTC и чужих серверов.
// Разговор в нить пишет бэкенд по ходу; кабинетный живёт, пока открыто окно.
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError, errorText, isPaywall } from '../api/http'
import { VOICES, voiceSessionCreate, type VoiceName, type VoiceTurn } from '../api/voice'
import { Modal, Paywall } from '../dom/kit'
import { Call, type CallState } from '../voice/call'
import { voiceSleeps } from '../voice/night'

type Phase = 'idle' | 'requesting' | CallState | 'error' | 'closed'

const VOICE_KEY = 'adam.golos'

/** Выбор живёт в браузере; закрытое хранилище — не повод ломать разговор. */
function savedVoice(): VoiceName {
  try {
    return VOICES.find((v) => v === localStorage.getItem(VOICE_KEY)) ?? VOICES[0]
  } catch { return VOICES[0] }
}

/** Отказ, после которого продолжать нет смысла: лимит, подписка, заморозка, вход. */
const isFinal = (e: unknown): boolean => e instanceof ApiError && [401, 402, 403, 404, 429].includes(e.status)

export function VoiceModal({ onClose, cabinetSessionId }: {
  onClose: () => void
  /** Голос внутри кабинета: роль и анкета — этой сессии. */
  cabinetSessionId?: number
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<unknown>(null)
  const [why, setWhy] = useState('')
  const [missed, setMissed] = useState(false)
  const [said, setSaid] = useState<{ user?: string; assistant?: string }>({})
  const [voice, setVoice] = useState<VoiceName>(savedVoice)
  const call = useRef<Call | null>(null)
  const sample = useRef<HTMLAudioElement | null>(null)

  function hang(): void {
    call.current?.close()
    call.current = null
  }
  useEffect(() => () => { hang(); sample.current?.pause() }, [])

  function choose(v: VoiceName): void {
    setVoice(v)
    try { localStorage.setItem(VOICE_KEY, v) } catch { /* выбор останется до закрытия окна */ }
    sample.current?.pause()
    sample.current = new Audio(`/golos/${i18n.language.slice(0, 2)}-${v}.mp3`)
    sample.current.play().catch((e: unknown) => console.error('[voice] проба голоса не зазвучала:', e))
  }

  function fail(e: unknown, text: string): void {
    console.error('[voice] разговор прерван:', e)
    setError(e)
    setWhy(text)
    setPhase('error')
    hang()
  }

  async function connect(): Promise<void> {
    sample.current?.pause()
    setError(null)
    setMissed(false)
    setSaid({})
    setPhase('requesting')
    let c: Call
    try {
      c = new Call({
        state: (s) => { if (call.current === c) setPhase(s) },
        line: (role: VoiceTurn['role'], text, fresh) => {
          setMissed(false)
          setSaid((p) => (role === 'user'
            ? { user: text }
            : { ...p, assistant: fresh || !p.assistant ? text : `${p.assistant} ${text}` }))
        },
        trouble: (e) => {
          if (isFinal(e)) fail(e, errorText(e, t, i18n.language))
          else { console.error('[voice] ход не удался:', e); setMissed(true) }
        },
      }, voice, cabinetSessionId)
    } catch (e) {
      fail(e, t('voice.connect_failed'))
      return
    }
    call.current = c
    try {
      await voiceSessionCreate(cabinetSessionId ? { cabinet_session_id: cabinetSessionId } : {})
    } catch (e) {
      if (call.current === c) fail(e, `${t('voice.session_failed')} ${errorText(e, t, i18n.language)}`)
      return
    }
    if (call.current !== c) return // окно закрыли, пока ждали
    try {
      await c.open()
    } catch (e) {
      if (call.current === c) fail(e, t('ui.err_mic'))
    }
  }

  const talking = phase !== 'idle' && phase !== 'error' && phase !== 'closed'
  // Ночью голос Дома спит (21.12.2026): не соединяем впустую, а говорим почему и куда писать.
  const sleeps = !talking && voiceSleeps()
  return (
    <Modal title={t('voice.title')} onClose={onClose} keep={talking}>
      <div className="voice-win">
        <span className="voice-face" data-live={phase === 'speaking' || phase === 'hearing' ? '1' : undefined}>
          <img src="/img/adam-480.webp" width={136} height={170} alt="" />
        </span>
        <p className="voice-state" role="status" style={{ marginTop: '1rem' }}>
          {phase === 'error' ? t('voice.connect_failed') : t(`voice.phase_${phase}`)}
        </p>
        {said.user && <p className="voice-said">{said.user}</p>}
        {said.assistant && <p className="voice-said voice-said--adam" aria-live="polite">{said.assistant}</p>}
        {missed && <p className="note" role="alert">{t('voice.turn_failed')}</p>}
      </div>
      {sleeps && <div className="note" role="status"><p>{t('night.voice_sleeps')}</p></div>}
      {phase === 'idle' && !sleeps && <p>{t('voice.intro')}</p>}
      {phase === 'error' && (isPaywall(error) ? <Paywall error={error} /> : <div className="warn" role="alert"><p>{why}</p></div>)}
      {!talking && (
        <div className="voice-pick" role="group" aria-label={t('voice.choose')}>
          <p>{t('voice.choose')}</p>
          <div className="seg">
            {VOICES.map((v, i) => (
              <button key={v} type="button" aria-pressed={v === voice} onClick={() => choose(v)}>{t('voice.option', { n: i + 1 })}</button>
            ))}
          </div>
        </div>
      )}
      <p style={{ textAlign: 'center' }}>
        {talking
          ? <button type="button" className="btn btn--quiet" onClick={() => { hang(); setPhase('closed') }}>{t('voice.hangup_btn')}</button>
          : <button type="button" className="btn" data-first disabled={sleeps} onClick={() => void connect()}>{t(phase === 'idle' ? 'voice.connect_btn' : 'ui.call_again')}</button>}
      </p>
    </Modal>
  )
}
