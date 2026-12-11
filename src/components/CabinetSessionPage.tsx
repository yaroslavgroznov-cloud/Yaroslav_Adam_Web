// Кабинет: анкета → (оплата) → разговор в роли. Номер сессии живёт в адресе,
// поэтому незакрытая оплата переживает перезагрузку и возврат из кошелька.
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  cabinetChatStream, cabinetSessionActive, cabinetSessionClose, cabinetSessionCreate, cabinetSessionGet,
  cabinetSessionMessages, cabinetsList, CabinetStreamLost, type Cabinet, type CabinetSession,
} from '../api/cabinets'
import { ApiError, errorText, isPaywall } from '../api/http'
import { DomShell } from '../dom/DomShell'
import { Icon } from '../dom/icons'
import { Ask, Empty, Failed, Field, Page, Paywall, Wait } from '../dom/kit'
import { go, useUrl } from '../dom/nav'
import { toast } from '../dom/toast'
import { useLoad } from '../dom/useLoad'
import { useWho } from '../dom/useWho'
import { useAttachments } from '../hooks/useAttachments'
import { formatUsd } from '../utils/currency'
import type { AttachmentInfo } from './AttachmentChip'
import { BuyModal, type BuyModalTarget } from './BuyModal'
import { ChatComposer } from './ChatComposer'
import { AdamName, FILES_ONLY, MessageBubble } from './MessageBubble'
import { RequestAccessModal } from './RequestAccessModal'
import { VoiceModal } from './VoiceModal'

interface Line { role: 'user' | 'assistant'; content: string; attachments?: AttachmentInfo[] }

const isOpen = (s: CabinetSession): boolean => s.payment_status === 'paid' || s.payment_status === 'free_family'

// Служебная метка провайдера, которая изредка просачивается в ответ.
const SANITIZED = '[System: Empty message content sanitised to satisfy protocol]'

/* ── Разговор ── */

function CabinetTalk({ cabinet, session, name, onFresh }: {
  cabinet: Cabinet; session: CabinetSession; name: string; onFresh: () => Promise<void>
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  const past = useLoad(() => cabinetSessionMessages(session.id, 100), session.id)
  const att = cabinet.intake_form?._attachments
  const files = useAttachments({ max: att?.max_per_message ?? 4, types: att?.types, allowed: !!att?.enabled })
  const [lines, setLines] = useState<Line[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [long, setLong] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [voice, setVoice] = useState(false)
  const [asking, setAsking] = useState(false)
  const feed = useRef<HTMLDivElement | null>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const all: Line[] = [...(past.data ?? []), ...lines]
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [past.data, lines, busy, failure])

  async function send(): Promise<void> {
    const content = input.trim() || FILES_ONLY
    const sent = files.take()
    setInput('')
    setFailure(null)
    setLines((prev) => [...prev, { role: 'user', content, attachments: sent }])
    setBusy(true)
    setLong(false)
    let ticks = 0
    try {
      const r = await cabinetChatStream(session.id, content, sent.map((f) => f.id), (s) => {
        if (s === 'working' && ++ticks >= 4) setLong(true)
      })
      setLines((prev) => [...prev, { role: 'assistant', content: r.reply.replace(SANITIZED, '').trim() }])
    } catch (e) {
      console.error('[cabinet] ход не состоялся:', e)
      if (!alive.current) return
      setFailure(e)
      // Отказ рубежа: вопрос не принят — возвращаем его в поле. Обрыв связи — ход идёт, вопрос остаётся.
      if (!(e instanceof CabinetStreamLost)) {
        setLines((prev) => prev.slice(0, -1))
        setInput((v) => v || (content === FILES_ONLY ? '' : content))
        files.restore(sent)
      }
    } finally {
      setBusy(false)
    }
  }

  const refresh = (): void => { setLines([]); setFailure(null); past.reload() }

  return (
    <DomShell
      title={name} fixed
      tools={<button type="button" className="ico" onClick={() => setVoice(true)} aria-label={t('cabinets.voice_in_cabinet')}><Icon name="voice" /></button>}
    >
      <header className="talk-head">
        <div className="talk-name"><p><b>{name}</b><span><a className="link" href="/cabinets">{t('cabinets.title')}</a></span></p></div>
        <div className="room form-end">
          <button type="button" className="act" onClick={() => setVoice(true)} title={t('cabinets.voice_in_cabinet')}><Icon name="voice" />{t('cabinets.voice_btn')}</button>
        </div>
      </header>
      {all.length > 0 && (
        <div className="strip">
          <div className="strip-in">
            <p className="muted">{t('cabinets.history_resumed')}</p>
            <button type="button" className="act" disabled={busy} onClick={() => setAsking(true)}>{t('cabinets.fresh_start_btn')}</button>
          </div>
        </div>
      )}
      <div className="feed-box">
        <main id="main" ref={feed} tabIndex={-1} className="feed" aria-label={name} aria-busy={busy}>
          <div className="feed-in">
            {past.loading && !past.data && <div className="hush--mid"><Wait /></div>}
            {!!past.error && <Failed error={past.error} onRetry={past.reload} />}
            {past.data && all.length === 0 && !busy && (
              <div className="hello">
                <span className="hello-face"><img src="/img/adam-480.webp" width={168} height={210} alt="" /></span>
                <p>{t('cabinets.start_hint')}</p>
              </div>
            )}
            {all.map((m, i) => <MessageBubble key={i} role={m.role} content={m.content} attachments={m.attachments} />)}
            {busy && <div className="msg"><AdamName /><Wait text={t(long ? 'cabinets.thinking_long' : 'cabinets.thinking')} /></div>}
            {!!failure && !busy && (failure instanceof CabinetStreamLost
              ? <div className="warn" role="alert"><p>{t('cabinets.stream_lost')}</p><button type="button" className="act" onClick={refresh}>{t('headerActions.refresh')}</button></div>
              : isPaywall(failure) ? <Paywall error={failure} /> : <Failed title={t('ui.not_sent')} error={failure} />)}
          </div>
        </main>
      </div>
      <ChatComposer value={input} onChange={setInput} onSend={() => void send()} hold={busy} files={files} placeholder={t('cabinets.input_placeholder')} />
      {voice && <VoiceModal cabinetSessionId={session.id} onClose={() => { setVoice(false); refresh() }} />}
      {asking && (
        <Ask
          title={t('cabinets.fresh_start_btn')} text={t('cabinets.confirm_fresh_start')} yes={t('ui.start_fresh')}
          onYes={() => { onFresh().catch((e: unknown) => toast(errorText(e, t, i18n.language))) }} onClose={() => setAsking(false)}
        />
      )}
    </DomShell>
  )
}

/* ── Анкета ── */

type Answers = Record<string, string>

function Intake({ cabinet, busy, onStart }: {
  cabinet: Cabinet; busy: boolean; onStart: (a: Answers) => void
}): React.ReactElement {
  const { t } = useTranslation()
  const [answers, setAnswers] = useState<Answers>({})
  const fields = cabinet.intake_form?.fields ?? []
  const put = (k: string) => (e: { target: { value: string } }): void => setAnswers((a) => ({ ...a, [k]: e.target.value }))
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onStart(answers) }}>
      {fields.length > 0 && <h2>{t('cabinets.intake_title')}</h2>}
      {fields.map((f) => {
        const own = `cabinets_catalog.${cabinet.slug}.intake.${f.name}`
        const label = t(`${own}.label`, { defaultValue: t(`intake_fields.${f.name}.label`, { defaultValue: f.label }) })
        const common = { className: 'inp', name: f.name, value: answers[f.name] ?? '', onChange: put(f.name), required: !!f.required }
        return (
          <Field key={f.name} label={f.required ? `${label} *` : label}>
            {f.type === 'textarea' ? <textarea rows={3} {...common} />
              : f.type === 'select' && f.options ? (
                <select {...common}>
                  <option value="">—</option>
                  {f.options.map((o) => <option key={o} value={o}>{t(`${own}.options.${o}`, { defaultValue: t(`intake_options.${o}`, { defaultValue: o }) })}</option>)}
                </select>
              ) : <input type={['date', 'time', 'number'].includes(f.type) ? f.type : 'text'} {...common} />}
          </Field>
        )
      })}
      <div className="form-end">
        <button type="submit" className="btn" disabled={busy}>{busy ? t('ui.sending') : t('cabinets.start_session')}</button>
      </div>
    </form>
  )
}

/* ── Оплата сессии ── */

function Offers({ cabinet, session, name, onOpen }: {
  cabinet: Cabinet; session: CabinetSession; name: string; onOpen: (s: CabinetSession) => void
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [buy, setBuy] = useState<BuyModalTarget | null>(null)
  const [checking, setChecking] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const perMonth = `/ ${t('cabinets.month')}`
  const monthly = cabinet.price_usd_subscription_monthly

  // Оплату подтверждает блокчейн: спрашиваем сами, страницу обновлять не нужно.
  const onOpenRef = useRef(onOpen)
  useEffect(() => { onOpenRef.current = onOpen })
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return
      cabinetSessionGet(session.id).then(
        (s) => { if (isOpen(s)) onOpenRef.current(s) },
        (e: unknown) => console.error('[cabinet] статус оплаты не прочитан:', e),
      )
    }, 8000)
    return () => window.clearInterval(id)
  }, [session.id])

  async function check(): Promise<void> {
    setChecking(true)
    try {
      let s = await cabinetSessionGet(session.id)
      // Подписка открывает новые сессии, а не уже созданную неоплаченную.
      if (!isOpen(s) && subscribed) s = await cabinetSessionCreate(cabinet.slug, session.intake_data)
      if (isOpen(s)) onOpen(s)
      else toast(t('ui.not_paid_yet'))
    } catch (e) {
      toast(errorText(e, t, i18n.language))
    } finally {
      setChecking(false)
    }
  }

  const offers: (BuyModalTarget & { price: string; about: string })[] = [
    {
      id: 'session', label: t('cabinets.tier_session_name'), about: t('cabinets.tier_session_desc'), hint: name,
      price: formatUsd(cabinet.price_usd_session), amount_usd: cabinet.price_usd_session,
      kind: 'cabinet_session', cabinet_slug: cabinet.slug, cabinet_session_id: session.id,
    },
    // «Тема» — подписка на один этот кабинет; у кого месячной цены нет, тому её и не предлагаем.
    ...(monthly ? [{
      id: 'topic', label: t('cabinets.tier_topic_name'), about: t('ui.topic_about'), hint: name,
      price: `${formatUsd(monthly)} ${perMonth}`, amount_usd: monthly, kind: 'subscription' as const, cabinet_slug: cabinet.slug,
    }] : []),
    {
      id: 'all_access', label: t('cabinets.tier_all_access_name'), about: t('tiers.all_perks_l1'),
      price: `${formatUsd(24.99)} ${perMonth}`, amount_usd: 24.99, kind: 'subscription', cabinet_slug: 'all_access',
    },
    {
      id: 'x_tier', label: t('cabinets.tier_x_name'), about: t('tiers.x_subtitle'),
      price: `${formatUsd(99)} ${perMonth}`, amount_usd: 99, kind: 'subscription', cabinet_slug: 'x_tier',
    },
  ]

  return (
    <section>
      <h2 style={{ marginBottom: '1rem' }}>{t('ui.choose_tier')}</h2>
      <div className="offers">
        {offers.map((o, i) => (
          <div key={o.id} className="offer">
            <div>
              <b>{o.label}</b> <span className="offer-price num">{o.price}</span>
              <p>{o.about}</p>
            </div>
            <button type="button" className={i === 0 ? 'btn btn--small' : 'btn btn--quiet btn--small'} onClick={() => { if (o.kind === 'subscription') setSubscribed(true); setBuy(o) }}>
              {t('ui.pay')}
            </button>
          </div>
        ))}
      </div>
      <p className="form-end" style={{ marginTop: '1.25rem' }}>
        <button type="button" className="act" disabled={checking} onClick={() => void check()}>{t('ui.i_paid')}</button>
        <span className="muted">{t('ui.pay_auto')}</span>
      </p>
      {buy && <BuyModal target={buy} onClose={() => setBuy(null)} />}
    </section>
  )
}

/* ── Кабинет целиком ── */

export function CabinetSessionPage({ slug }: { slug: string }): React.ReactElement {
  const { t } = useTranslation()
  const who = useWho()
  const asked = Number(useUrl().searchParams.get('session')) || null
  const { data, error, reload, set } = useLoad(async () => {
    const cabinet = (await cabinetsList()).find((c) => c.slug === slug) ?? null
    let session: CabinetSession | null = null
    if (cabinet?.is_active) {
      // Чужая или стёртая сессия из адреса — не повод не пустить в кабинет.
      if (asked) session = await cabinetSessionGet(asked).catch((e: unknown) => {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null
        throw e
      })
      session ??= await cabinetSessionActive(slug)
    }
    return { cabinet, session }
  }, slug)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [request, setRequest] = useState(false)

  const cabinet = data?.cabinet ?? null
  const session = data?.session ?? null
  const name = cabinet ? t(`cabinets_catalog.${cabinet.slug}.name`, { defaultValue: cabinet.name }) : t('cabinets.title')

  const open = (s: CabinetSession | null): void => {
    set((d) => ({ ...d, session: s }))
    go(s ? `/cabinets/${slug}?session=${s.id}` : `/cabinets/${slug}`, { replace: true })
  }

  async function start(answers: Answers): Promise<void> {
    setBusy(true)
    setFailure(null)
    try {
      open(await cabinetSessionCreate(slug, answers))
    } catch (e) {
      console.error('[cabinet] сессия не создана:', e)
      setFailure(e)
    } finally {
      setBusy(false)
    }
  }

  if (cabinet && session && isOpen(session)) {
    return (
      <CabinetTalk
        key={session.id} cabinet={cabinet} session={session} name={name}
        onFresh={async () => { await cabinetSessionClose(session.id); open(null) }}
      />
    )
  }

  const back = { href: '/cabinets', label: t('cabinets.title') }
  const closed = cabinet?.access_mode === 'creator_grant' && !cabinet.can_access
  return (
    <DomShell title={name}>
      <Page title={name} back={back} narrow lead={cabinet ? t(`cabinets_catalog.${slug}.description`, { defaultValue: cabinet.description ?? '' }) : undefined}>
        {!data && !error && <Wait />}
        {!!error && <Failed error={error} onRetry={reload} />}
        {data && !cabinet && <Empty title={t('ui.no_such_cabinet')}><a className="btn" href="/cabinets">{t('cabinets.title')}</a></Empty>}
        {cabinet && !cabinet.is_active && <Empty title={t('cabinets.not_active_yet')} />}
        {cabinet?.is_active && closed && (
          <Empty title={t('cabinets.by_invitation')} text={t('grant_request.intro')}>
            <button type="button" className="btn" onClick={() => setRequest(true)}>{t('ui.request_access')}</button>
          </Empty>
        )}
        {cabinet?.is_active && !closed && !session && (
          <>
            {who?.family === false && cabinet.access_mode === 'open' && (
              <p className="note num" style={{ marginBottom: '2rem' }}>{t('ui.session_price', { price: formatUsd(cabinet.price_usd_session) })}</p>
            )}
            <Intake cabinet={cabinet} busy={busy} onStart={(a) => void start(a)} />
            {!!failure && <div className="sect"><Failed error={failure} /></div>}
          </>
        )}
        {cabinet && session && <Offers cabinet={cabinet} session={session} name={name} onOpen={open} />}
        {request && cabinet && <RequestAccessModal cabinetSlug={slug} cabinetName={name} initialEmail={who?.email} onClose={() => setRequest(false)} />}
      </Page>
    </DomShell>
  )
}
