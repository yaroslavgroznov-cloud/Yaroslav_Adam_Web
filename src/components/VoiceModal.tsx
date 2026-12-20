// Голос с Адамом (F.15): WebRTC напрямую к Realtime по одноразовому ключу от бэкенда.
// Сказанное после звонка уходит в беседу, из чата или кабинета — своей.
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError, errorText, isPaywall } from '../api/http'
import { voiceSessionCreate, voiceTranscriptFlush, type VoiceTurn } from '../api/voice'
import { Modal, Paywall } from '../dom/kit'

type Phase = 'idle' | 'requesting' | 'connecting' | 'live' | 'error' | 'closed'

const REALTIME_SDP_URL = 'https://api.openai.com/v1/realtime/calls'

// iPhone вне «приложения» микрофон в WebRTC не отдаёт.
const IOS_IN_BROWSER = typeof navigator !== 'undefined'
  && /iPad|iPhone|iPod/.test(navigator.userAgent)
  && (navigator as { standalone?: boolean }).standalone !== true

interface RealtimeEvent {
  type?: string
  transcript?: string
  item?: { role?: string; content?: { transcript?: string; text?: string }[] }
}

/** Ждём кандидатов ICE не дольше двух секунд: дальше звонок уходит с тем, что есть. */
function iceReady(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const finish = (): void => {
      window.clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange', check)
      resolve()
    }
    const check = (): void => { if (pc.iceGatheringState === 'complete') finish() }
    const timer = window.setTimeout(finish, 2000)
    pc.addEventListener('icegatheringstatechange', check)
  })
}

export function VoiceModal({ onClose, cabinetSessionId }: {
  onClose: () => void
  /** Голос внутри кабинета: роль и запись — этой сессии. */
  cabinetSessionId?: number
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<unknown>(null)
  const [why, setWhy] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const line = useRef<{ pc?: RTCPeerConnection; mic?: MediaStream; turns: VoiceTurn[]; off: boolean }>({ turns: [], off: false })

  function hang(): void {
    const l = line.current
    l.off = true
    l.pc?.close()
    l.mic?.getTracks().forEach((tr) => tr.stop())
    if (audio.current) audio.current.srcObject = null
    const turns = l.turns
    l.turns = []
    if (turns.length) {
      voiceTranscriptFlush(turns, { cabinet_session_id: cabinetSessionId }).catch((e: unknown) => {
        console.error('[voice] запись разговора не сохранилась:', e)
      })
    }
  }
  const hangRef = useRef(hang)
  useEffect(() => { hangRef.current = hang })
  useEffect(() => () => hangRef.current(), [])

  function fail(e: unknown, text: string): void {
    console.error('[voice] не соединилось:', e)
    setError(e)
    setWhy(text)
    setPhase('error')
    hang()
  }

  /** Реплики с меткой времени: расшифровка человека приходит позже ответа Адама,
   *  порядок восстанавливает бэкенд по ts. */
  function listen(dc: RTCDataChannel, turns: VoiceTurn[]): void {
    let userAt: number | null = null
    let adamAt: number | null = null
    const add = (role: VoiceTurn['role'], text: string | undefined, ts: number): void => {
      const content = (text ?? '').trim()
      if (content) turns.push({ role, content, ts })
    }
    dc.onmessage = (ev: MessageEvent) => {
      let data: RealtimeEvent
      try { data = JSON.parse(String(ev.data)) as RealtimeEvent } catch { return } // не JSON — не реплика
      switch (data.type) {
        case 'input_audio_buffer.speech_started': userAt = Date.now(); break
        case 'response.created': adamAt = Date.now(); break
        case 'conversation.item.input_audio_transcription.completed':
          add('user', data.transcript, userAt ?? Date.now()); userAt = null; break
        case 'response.audio_transcript.done':
        case 'response.output_audio_transcript.done':
          add('assistant', data.transcript, adamAt ?? Date.now()); adamAt = null; break
        case 'conversation.item.created':
          if (data.item?.role) {
            add(data.item.role === 'assistant' ? 'assistant' : 'user',
              (data.item.content ?? []).map((p) => (p.transcript ?? p.text ?? '').trim()).filter(Boolean).join(' '), Date.now())
          }
      }
    }
  }

  async function connect(): Promise<void> {
    const l: typeof line.current = { turns: [], off: false }
    line.current = l
    setError(null)
    setPhase('requesting')

    let session
    try {
      session = await voiceSessionCreate(cabinetSessionId ? { cabinet_session_id: cabinetSessionId } : {})
      if (!session.client_secret?.value) throw new ApiError(503, 'нет ключа сессии')
    } catch (e) {
      fail(e, `${t('voice.session_failed')} ${errorText(e, t, i18n.language)}`)
      return
    }
    if (l.off) return // окно закрыли, пока ждали

    try {
      l.mic = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      fail(e, t('ui.err_mic'))
      return
    }
    if (l.off) { l.mic.getTracks().forEach((tr) => tr.stop()); return }

    setPhase('connecting')
    try {
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
      l.pc = pc
      // Явный приём голоса Адама: дорожка микрофона займёт этот же канал.
      pc.addTransceiver('audio', { direction: 'recvonly' })
      pc.ontrack = (ev) => {
        if (!audio.current || !ev.streams[0]) return
        audio.current.srcObject = ev.streams[0]
        audio.current.play().catch((e: unknown) => console.error('[voice] звук не запустился:', e))
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setPhase('live')
        if (pc.connectionState === 'failed') fail(new Error('ICE failed'), t('voice.connect_failed'))
      }
      listen(pc.createDataChannel('oai-events'), l.turns)
      for (const tr of l.mic.getTracks()) pc.addTrack(tr, l.mic)
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      await iceReady(pc)
      const r = await fetch(`${REALTIME_SDP_URL}?model=${encodeURIComponent(session.model ?? 'gpt-realtime')}`, {
        method: 'POST',
        body: pc.localDescription?.sdp ?? offer.sdp ?? '',
        headers: { Authorization: `Bearer ${session.client_secret.value}`, 'Content-Type': 'application/sdp' },
      })
      if (!r.ok) throw new Error(`realtime ${r.status}: ${(await r.text()).slice(0, 300)}`)
      await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() })
    } catch (e) {
      if (!l.off) fail(e, t('voice.connect_failed'))
    }
  }

  const talking = phase === 'live' || phase === 'connecting' || phase === 'requesting'
  return (
    <Modal title={t('voice.title')} onClose={onClose} keep={talking}>
      <div className="voice-win">
        <span className="voice-face" data-live={phase === 'live' ? '1' : undefined}>
          <img src="/img/adam-480.webp" width={136} height={170} alt="" />
        </span>
        <p className="voice-state" role="status" style={{ marginTop: '1rem' }}>
          {phase === 'error' ? t('voice.connect_failed') : t(`voice.phase_${phase}`)}
        </p>
      </div>
      {phase === 'idle' && <p>{t('voice.intro')}</p>}
      {IOS_IN_BROWSER && phase === 'idle' && <p className="note">{t('voice.ios_pwa_warning')}</p>}
      {phase === 'error' && (isPaywall(error) ? <Paywall error={error} /> : <div className="warn" role="alert"><p>{why}</p></div>)}
      <p style={{ textAlign: 'center' }}>
        {talking
          ? <button type="button" className="btn btn--quiet" onClick={() => { hang(); setPhase('closed') }}>{t('voice.hangup_btn')}</button>
          : <button type="button" className="btn" data-first onClick={() => void connect()}>{t(phase === 'idle' ? 'voice.connect_btn' : 'ui.call_again')}</button>}
      </p>
      <audio ref={audio} autoPlay playsInline hidden />
    </Modal>
  )
}
