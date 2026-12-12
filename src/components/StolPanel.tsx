// Стол — общий разговор семьи, до 12 мест (F.56). Адам слышит и отвечает, когда позвали.
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/http'
import { stolList, stolMessages, stolPostMessage, type StolConversation, type StolMessage } from '../api/stol'
import { DomShell } from '../dom/DomShell'
import { Empty, Failed, FamilyOnly, Wait } from '../dom/kit'
import { useLoad } from '../dom/useLoad'
import { useWho } from '../dom/useWho'
import { useAttachments } from '../hooks/useAttachments'
import { AdamMarkdown } from './AdamMarkdown'
import { AttachmentChip } from './AttachmentChip'
import { ChatComposer } from './ChatComposer'
import { AdamName, FILES_ONLY } from './MessageBubble'

// Граница слова через [\s.,!?:;]: \b в JS не знает кириллицы.
const CALLS_ADAM = /(?:^|[\s.,!?:;])@?\s*(?:adam|адам)(?:$|[\s.,!?:;])/iu

const merge = (prev: StolMessage[], fresh: StolMessage[]): StolMessage[] => {
  const known = new Set(prev.map((m) => m.id))
  const add = fresh.filter((m) => !known.has(m.id))
  return add.length ? [...prev, ...add].sort((a, b) => a.id - b.id) : prev
}

interface Table { conv: StolConversation | null; messages: StolMessage[] }

export function StolPanel(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const who = useWho()
  const files = useAttachments()
  const { data, error, loading, reload, set } = useLoad<Table>(async () => {
    const conv = (await stolList())[0] ?? null
    return { conv, messages: conv ? await stolMessages(conv.id, { limit: 200 }) : [] }
  })
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [adam, setAdam] = useState<'thinks' | 'silent' | null>(null)
  const feed = useRef<HTMLDivElement | null>(null)
  const stick = useRef(true)

  const conv = data?.conv ?? null
  const messages = data?.messages ?? []
  const lastId = messages[messages.length - 1]?.id ?? 0
  const last = useRef(lastId)
  useEffect(() => { last.current = lastId }, [lastId])

  useEffect(() => {
    if (!conv) return
    let alive = true
    const ask = (): void => {
      if (document.hidden) return
      stolMessages(conv.id, { afterId: last.current, limit: 100 }).then((fresh) => {
        if (!alive || fresh.length === 0) return
        set((d) => ({ ...d, messages: merge(d.messages, fresh) }))
        if (fresh.some((m) => m.is_adam)) setAdam(null)
      }, (e: unknown) => console.error('[stol] новые слова не прочитаны:', e))
    }
    const id = window.setInterval(ask, 3000)
    window.addEventListener('focus', ask)
    return () => { alive = false; window.clearInterval(id); window.removeEventListener('focus', ask) }
  }, [conv, set])

  useEffect(() => {
    if (adam !== 'silent') return
    const id = window.setTimeout(() => setAdam(null), 4000)
    return () => window.clearTimeout(id)
  }, [adam])

  useEffect(() => {
    if (stick.current && feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [lastId, adam, failure])

  async function send(): Promise<void> {
    if (!conv) return
    const content = input.trim() || FILES_ONLY
    const called = CALLS_ADAM.test(content)
    const sent = files.take()
    stick.current = true
    setInput('')
    setFailure(null)
    setBusy(true)
    setAdam(called ? 'thinks' : null)
    try {
      const fresh = await stolPostMessage(conv.id, content, sent.map((f) => f.id))
      set((d) => ({ ...d, messages: merge(d.messages, fresh) }))
      if (fresh.some((m) => m.is_adam)) setAdam(null)
      else if (!called) setAdam('silent')
    } catch (e) {
      console.error('[stol] не отправилось:', e)
      setFailure(e)
      setAdam(null)
      setInput(content === FILES_ONLY ? '' : content)
      files.restore(sent)
    } finally {
      setBusy(false)
    }
  }

  const time = (iso: string): string => {
    const d = new Date(iso)
    const today = d.toDateString() === new Date().toDateString()
    return d.toLocaleString(i18n.language, { ...(today ? {} : { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' })
  }
  const outsider = error instanceof ApiError && error.status === 403
  const title = conv?.title ?? t('stol.title')

  return (
    <DomShell title={title} fixed>
      <header className="talk-head">
        <div className="talk-name"><p><b>{title}</b><span>{t('stol.subtitle')}</span></p></div>
      </header>
      <div className="feed-box">
        <main
          id="main" ref={feed} tabIndex={-1} className="feed" aria-label={title}
          onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }}
          onDragOver={(e) => { if (files.enabled) e.preventDefault() }}
          onDrop={(e) => { e.preventDefault(); void files.add(e.dataTransfer.files) }}
        >
          <div className="feed-in">
            {loading && !data && <div className="hush--mid"><Wait /></div>}
            {outsider && <FamilyOnly />}
            {!!error && !outsider && <Failed title={t('stol.load_failed')} error={error} onRetry={reload} />}
            {data && !conv && <Empty mid title={t('stol.no_conversations')} />}
            {conv && messages.length === 0 && (
              <Empty mid title={t('stol.empty_title')} text={t('stol.empty_hint').split(/<0>(.*?)<\/0>/).map((s, i) => (i % 2 ? <b key={i} style={{ fontWeight: 500 }}>{s}</b> : s))} />
            )}
            {messages.map((m) => {
              const att = m.attachments?.length > 0 && <div className="files" style={{ marginTop: '0.4rem' }}>{m.attachments.map((a) => <AttachmentChip key={a.id} attachment={a} />)}</div>
              if (m.is_adam) {
                return <article key={m.id} className="seat seat--adam"><AdamName /><AdamMarkdown text={m.content} />{att}</article>
              }
              const mine = !!who && m.by_email === who.email
              return (
                <article key={m.id} className={mine ? 'seat seat--me' : 'seat'}>
                  <p className="seat-who num">{mine ? t('chat.role_user') : m.by_name} · {time(m.created_at)}</p>
                  <div className="seat-box" dir="auto">{m.content === FILES_ONLY && att ? null : m.content}{att}</div>
                </article>
              )
            })}
            {adam === 'thinks' && <div className="seat"><AdamName /><Wait text={t('typing.adam_thinking')} /></div>}
            {adam === 'silent' && <p className="muted" role="status">{t('stol.adam_label').replace(/^✦\s*/, '')} {t('stol.adam_listens_silently')}</p>}
            {!!failure && <Failed title={t('stol.send_failed')} error={failure} />}
          </div>
        </main>
      </div>
      {conv && <ChatComposer value={input} onChange={setInput} onSend={() => void send()} hold={busy} files={files} placeholder={t('stol.input_placeholder')} />}
    </DomShell>
  )
}
