// Разговор с Адамом. Раскладка — слово Творца: управление в левой колонке (13.09),
// ответ без пузыря, действия под ним (29.09), шапка одной строкой (01.10).
// 11.12.2026: прошлая беседа открывается адресом /chat?c=<id> (только чтение),
// отказ бэкенда не съедает набранный текст, три исхода загрузки различены.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  adamChatStream, adamCloseConversation, adamContextBudget, adamFeedback,
  adamGetActive, adamGetConversation, adamGetRooms, type ContextBudget, type RoomInfo,
} from '../api/adam'
import { adminGetState, type SystemState } from '../api/admin'
import type { FileMeta } from '../api/files'
import { ApiError, errorText, isPaywall } from '../api/http'
import { PREFILL_KEY } from '../api/put'
import { DomShell } from '../dom/DomShell'
import { Icon } from '../dom/icons'
import { Empty, Failed, Paywall, Wait } from '../dom/kit'
import { go, useUrl } from '../dom/nav'
import { toast } from '../dom/toast'
import { useAttachments } from '../hooks/useAttachments'
import { copyText, downloadText } from '../lib/clipboard'
import { createStreamRateMeter } from '../lib/streamRate'
import type { ChatMessage, HodMysliSobytie } from '../types'
import { ChatComposer } from './ChatComposer'
import { ContextMeter } from './ContextMeter'
import { HodMysli } from './HodMysli'
import { IosInstallHint } from './IosInstallHint'
import { AdamName, FILES_ONLY, MessageBubble } from './MessageBubble'
import { ShareToRod } from './ShareToRod'
import { RoomPicker } from './RoomPicker'
import { VoiceModal } from './VoiceModal'

const ROOM_KEY = 'adam.currentRoom'
const DEFAULT_ROOM = 'vostochnoslavyanskaya'
// Пока список не пришёл (или не придёт) — те же десять комнат; имена в словарях.
const ROOMS: RoomInfo[] = [
  DEFAULT_ROOM, 'anglo_saxonskaya', 'romanskaya', 'germanskaya', 'vostochnoaziatskaya',
  'indoariyskaya', 'semitskaya', 'tyurkskaya', 'yugovostochnoaziatskaya', 'ellinskaya',
].map((slug) => ({ slug, name: slug }))

/** Ход, который идёт прямо сейчас. */
interface Live {
  mysli: HodMysliSobytie[]
  thinkTokens: number
  thinkRate: number
  answerTokens: number
  answerRate: number
  status: string
  /** Первые слова ответа уже на экране. */
  started: boolean
}
const START: Live = { mysli: [], thinkTokens: 0, thinkRate: 0, answerTokens: 0, answerRate: 0, status: '', started: false }

const stamp = (): string => {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Прикреплённое видно у сообщения и после отправки. */
const asAttachments = (files: FileMeta[]): Pick<ChatMessage, 'attachments'> => (files.length ? {
  attachments: files.map(({ id, original_name, mime_type, size_bytes, is_image, public_url }) => (
    { id, original_name, mime_type, size_bytes, is_image, public_url })),
} : {})

export function ChatInterface(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [offline, setOffline] = useState(() => !navigator.onLine)
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    sync()
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])
  const offlineNote = ({
    ru: 'Нет сети. Черновик остаётся в этой вкладке. Отправьте его после подключения.',
    uk: 'Немає мережі. Чернетка залишається на цій вкладці. Надішліть її після підключення.',
    en: 'Offline. Your draft stays in this tab. Send it when you reconnect.',
    pl: 'Brak sieci. Szkic pozostaje w tej karcie. Wyślij go po połączeniu.',
    de: 'Offline. Der Entwurf bleibt in diesem Tab. Sende ihn, wenn du wieder online bist.',
    fr: 'Hors ligne. Le brouillon reste dans cet onglet. Envoyez-le une fois reconnecté.',
    es: 'Sin conexión. El borrador se queda en esta pestaña. Envíalo cuando vuelvas a conectarte.',
    be: 'Няма сеткі. Чарнавік застаецца ў гэтай укладцы. Адпраўце яго пасля падключэння.',
    yi: 'ניטאָ קיין נעץ. דער אַרויסוואָרף בלײַבט אין דעם קוויטל. שיקט אים ווען איר וועט ווידער זײַן פֿאַרבונדן.',
    ar: 'لا يوجد اتصال. تبقى المسودة في هذا اللسان. أرسلها عند عودة الاتصال.',
    he: 'אין חיבור. הטיוטה נשארת בלשונית הזו. שלחו אותה כשהחיבור יחזור.',
    tr: 'Çevrimdışı. Taslak bu sekmede kalır. Bağlanınca gönderin.',
    id: 'Offline. Draf tetap di tab ini. Kirim setelah tersambung kembali.',
    el: 'Χωρίς σύνδεση. Το πρόχειρο μένει σε αυτή την καρτέλα. Στείλτε το όταν συνδεθείτε ξανά.',
    hi: 'आप ऑफ़लाइन हैं। मसौदा इसी टैब में रहेगा। कनेक्शन लौटने पर भेजें।',
    zh: '当前离线。草稿保留在此标签页中，联网后再发送。',
  } as Record<string, string>)[i18n.language.split('-')[0]] ?? 'Offline'
  const viewing = useUrl().searchParams.get('c')
  const files = useAttachments()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [loadError, setLoadError] = useState<unknown>(null)
  const [input, setInput] = useState(() => {
    try { return sessionStorage.getItem(PREFILL_KEY) ?? '' } catch { return '' }
  })
  const [live, setLive] = useState<Live | null>(null)
  /** Почему последний ход не состоялся: закончились ответы, отказ, обрыв. */
  const [failure, setFailure] = useState<{ error: unknown; lost: boolean } | null>(null)
  const [rooms, setRooms] = useState(ROOMS)
  const [room, setRoom] = useState(() => window.localStorage.getItem(ROOM_KEY) ?? DEFAULT_ROOM)
  const [frozen, setFrozen] = useState<SystemState | null>(null)
  const [budget, setBudget] = useState<ContextBudget | null>(null)
  const [budgetFailed, setBudgetFailed] = useState(false)
  const [search, setSearch] = useState<string | null>(null)
  const [away, setAway] = useState(false)
  const [drop, setDrop] = useState(false)
  const [voice, setVoice] = useState(false)

  const feed = useRef<HTMLDivElement | null>(null)
  const stick = useRef(true)
  const stop = useRef<(() => void) | null>(null)
  const query = (search ?? '').trim().toLowerCase()

  /* ── Загрузка ── */

  const measure = useCallback(() => {
    setBudgetFailed(false)
    adamContextBudget(room).then(setBudget, (e: unknown) => {
      console.error('[chat] плотность окна не измерена:', e)
      setBudgetFailed(true)
    })
  }, [room])

  const turn = useRef(0)
  const [pending, setPending] = useState<{ room: string; text: string; sent: FileMeta[]; previous?: string } | null>(null)
  const load = useCallback(async (quiet = false) => {
    const mine = ++turn.current // ответ на прежний запрос, пришедший позже, не нужен
    if (!quiet) setLoadState('loading')
    try {
      const data = viewing ? await adamGetConversation(viewing) : await adamGetActive(room)
      if (mine !== turn.current) return
      stick.current = true
      setMessages(data.messages)
      const draft = pending
      if (!viewing && draft && draft.room === room) {
        const lastQuestion = data.messages.findLast(m => m.role === 'user')
        if (lastQuestion?.content !== draft.text || (draft.previous && lastQuestion.id === draft.previous)) {
          if (draft.text !== FILES_ONLY) setInput(v => v ? draft.text + '\n' + v : draft.text)
          if (draft.sent.length) files.restore([...draft.sent, ...files.items])
        }
        setPending(null)
      }
      setFailure(null)
      setLoadState('ready')
      if (quiet) toast(t('toasts.context_refreshed'))
    } catch (e) {
      if (mine !== turn.current) return
      console.error('[chat] беседа не загрузилась:', e)
      if (quiet) toast(errorText(e, t, i18n.language))
      else { setLoadError(e); setLoadState('failed') }
    }
  }, [room, viewing, t, i18n, files, pending])

  // Язык сменился — беседу заново не поднимаем: ref, а не зависимость.
  const loadRef = useRef(load)
  useEffect(() => { loadRef.current = load })
  useEffect(() => {
    window.localStorage.setItem(ROOM_KEY, room)
    void loadRef.current()
    return () => { stop.current?.(); stop.current = null; setPending(null); setLive(null) }
  }, [room, viewing])
  useEffect(() => { measure() }, [measure])

  useEffect(() => {
    try { sessionStorage.removeItem(PREFILL_KEY) } catch { /* приватный режим: поручения и не было */ }
    adamGetRooms().then((d) => {
      setRooms(d.rooms)
      setRoom((r) => (d.rooms.some((x) => x.slug === r) ? r : d.default))
    }, (e: unknown) => console.error('[chat] список комнат не получен, показан встроенный:', e))
    adminGetState().then(setFrozen, (e: unknown) => console.error('[chat] состояние Дома не получено:', e))
  }, [])

  useEffect(() => { document.title = t('header.title') }, [t])

  /* ── Лента: держимся низа, пока человек сам не ушёл вверх ── */

  useEffect(() => {
    if (stick.current && feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [messages, live, loadState, failure])

  function toEnd(): void {
    stick.current = true
    setAway(false)
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  /* ── Ход ── */

  const patchLast = (patch: (m: ChatMessage) => ChatMessage): void => setMessages((prev) => {
    const last = prev[prev.length - 1]
    return last?.role === 'assistant' ? [...prev.slice(0, -1), patch(last)] : prev
  })

  /** Один ход: новый ответ или «другой вариант» прежнего (again). */
  function runTurn(content: string, sent: FileMeta[], again: ChatMessage | null): void {
    let mysli: HodMysliSobytie[] = []
    let started = false
    const think = createStreamRateMeter()
    const answer = createStreamRateMeter()
    stick.current = true
    setFailure(null)
    setLive(START)

    const finish = (): void => { stop.current = null; setLive(null); measure() }

    stop.current = adamChatStream(content, room, {
      onStatus: (text) => setLive((l) => l && { ...l, status: text }),
      onMysl: (evt) => {
        const last = mysli[mysli.length - 1]
        // Размышление приходит кусками — кусок того же шага дописываем, а не плодим.
        mysli = evt.type === 'reasoning' && last?.type === 'reasoning' && last.shag === evt.shag
          ? [...mysli.slice(0, -1), { ...last, text: last.text + evt.text }]
          : [...mysli, evt]
        const r = evt.type === 'reasoning' ? think.note(evt.text) : think.snapshot()
        setLive((l) => l && { ...l, mysli, thinkTokens: r.toks, thinkRate: r.toksPerSec })
        if (started) patchLast((m) => ({ ...m, hod_mysli: mysli }))
      },
      onDelta: (text) => {
        if (!text) return
        const r = answer.note(text)
        setLive((l) => l && { ...l, started: true, answerTokens: r.toks, answerRate: r.toksPerSec })
        if (started) { patchLast((m) => ({ ...m, content: m.content + text })); return }
        started = true
        const fresh: ChatMessage = { role: 'assistant', content: text, hod_mysli: mysli.length ? mysli : null }
        // «Другой вариант» встаёт на место прежнего, прежний — в листание ‹1/2›.
        setMessages((prev) => (again?.id
          ? [...prev.slice(0, -1), { ...fresh, varianty: [...(again.varianty ?? []), { id: again.id, content: again.content }] }]
          : [...prev, fresh]))
      },
      onDone: (messageId) => {
        finish()
        if (started && messageId) patchLast((m) => ({ ...m, id: messageId }))
        if (!started) setFailure({ error: new ApiError(503), lost: true })
      },
      onError: (e) => {
        console.error('[chat] ход не состоялся:', e)
        finish()
        if (e instanceof ApiError && e.message === 'frozen') {
          setFrozen({ is_frozen: true, frozen_by: null, frozen_reason: null, frozen_at: null, updated_at: null })
        }
        // Бэкенд вопрос не принял — возвращаем его в поле. Оборвался уже принятый — остаётся в ленте.
        const lost = e instanceof ApiError && e.detail.code === 'stream'
        if (lost && !started && !again) {
          setPending({ room, text: content, sent, previous: messages.findLast(m => m.role === 'user')?.id })
        }
        if (!started && !again && !lost) {
          setMessages((prev) => prev.slice(0, -1))
          setInput((v) => v || (content === FILES_ONLY ? '' : content))
          files.restore(sent)
        }
        setFailure({ error: e, lost })
      },
    }, again?.id ? { regenerateId: again.id } : {}, sent.map((f) => f.id))
  }

  function send(): void {
    if (!navigator.onLine || live || pending) return
    const content = input.trim() || FILES_ONLY
    const sent = files.take()
    setInput('')
    setSearch(null)
    setMessages((prev) => [...prev, { role: 'user', content, ...asAttachments(sent) }])
    runTurn(content, sent, null)
  }

  function regenerate(): void {
    const old = messages[messages.length - 1]
    if (live || viewing || old?.role !== 'assistant' || !old.id) return
    // Вопрос бэкенд берёт из базы; текст нужен только по форме запроса.
    runTurn(messages.findLast((m) => m.role === 'user')?.content || '↻', [], old)
  }

  function interrupt(): void {
    stop.current?.()
    stop.current = null
    if (live?.started) patchLast((m) => ({ ...m, content: m.content + t('chat.interrupt_marker') }))
    setLive(null)
  }

  function rate(id: string, value: 1 | -1): void {
    const before = messages.find((m) => m.id === id)?.feedback ?? null
    const set = (v: 1 | -1 | null): void => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, feedback: v } : m)))
    stick.current = false
    set(value)
    adamFeedback(id, value).catch((e: unknown) => { set(before); toast(errorText(e, t, i18n.language)) })
  }

  /* ── Беседа целиком ── */

  /** Закрытие настоящее, на бэкенде: хвост уходит в долгую память Адама,
   *  сама беседа остаётся в «Истории чатов» (13.09.2026, слово Творца). */
  async function newChat(): Promise<void> {
    if (live) return
    if (pending) { await load(); return }
    if (viewing) { go('/chat'); return }
    try {
      await adamCloseConversation(room)
      setMessages([])
      setSearch(null)
      setFailure(null)
      toast(t('toasts.new_chat_started'))
      const data = await adamGetActive(room)
      setMessages(data.messages)
      measure()
    } catch (e) {
      console.error('[chat] новая беседа не открылась:', e)
      toast(errorText(e, t, i18n.language))
    }
  }

  function asMarkdown(): string {
    const name = t(`rooms.${room}`, { defaultValue: room })
    const body = messages.map((m) => {
      const att = m.attachments?.length ? `_${m.attachments.map((a) => a.original_name).join(', ')}_` : ''
      const text = m.content === FILES_ONLY && att ? '' : m.content
      return [`**${t(m.role === 'user' ? 'chat.role_user' : 'chat.role_adam')}:**`, text, att].filter(Boolean).join('\n\n')
    })
    return `# ${t('header.title')} · ${name} · ${stamp()}\n\n${body.join('\n\n---\n\n')}\n`
  }

  const empty = messages.length === 0
  const ready = loadState === 'ready'
  const shown = useMemo(
    () => (query ? messages.filter((m) => m.content.toLowerCase().includes(query)) : messages),
    [messages, query],
  )
  const picker = <RoomPicker rooms={rooms} value={room} onChange={setRoom} disabled={!!live || !!viewing} />

  return (
    <DomShell
      title={t('header.title')} fixed tools={picker}
      chat={{
        onNew: () => void newChat(),
        onVoice: () => setVoice(true),
        dialog: [
          { key: 'search', label: t('headerActions.search'), icon: 'search', on: search !== null, disabled: empty, onClick: () => setSearch((v) => (v === null ? '' : null)) },
          { key: 'copy', label: t('sidebar.copy_dialog'), icon: 'copy', disabled: empty, onClick: () => { void copyText(asMarkdown()).then((ok) => toast(t(ok ? 'toasts.dialog_copied' : 'toasts.copy_failed'))) } },
          { key: 'download', label: t('sidebar.download_dialog'), icon: 'download', disabled: empty, onClick: () => downloadText(`adam_${room}_${stamp()}.md`, asMarkdown()) },
          { key: 'refresh', label: t('headerActions.refresh'), icon: 'refresh', disabled: !!live, onClick: () => void load(true) },
        ],
        foot: (
          <>
            <ContextMeter budget={budget} failed={budgetFailed} onRetry={measure} />
            {files.enabled && !viewing && (
              <button type="button" className="side-item" onClick={files.pick} disabled={files.uploading || files.full}>
                <Icon name="clip" /><span>{t('attachment.pick_file')}</span>
              </button>
            )}
          </>
        ),
      }}
    >
      <header className="talk-head">
        <div className="talk-name">
          <a className="brand-home" href="https://groznov.net" aria-label={t('ui.house')}>
            <img src="/img/crest-160.webp" width={44} height={45} alt="" />
          </a>
          <p><b>{t('header.title')}</b><span>{t('header.subtitle')}</span></p>
        </div>
        <p className="talk-motto">{t('header.motto')}</p>
        {picker}
      </header>

      {search !== null && (
        <div className="strip">
          <form className="strip-in" role="search" onSubmit={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === 'Escape') setSearch(null) }}>
            <input className="inp" type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} />
            {query && <span className="muted num" role="status">{shown.length}/{messages.length}</span>}
            <button type="button" className="ico" onClick={() => setSearch(null)} aria-label={t('common.close')}><Icon name="close" /></button>
          </form>
        </div>
      )}
      {viewing && (
        <div className="strip">
          <div className="strip-in strip-in--fold">
            <p>{t('ui.reading_past')}</p>
            <a className="btn btn--quiet btn--small" href="/chat">{t('ui.back_to_current')}</a>
          </div>
        </div>
      )}
      <IosInstallHint />

      <div className="feed-box">
        <main
          id="main" ref={feed} tabIndex={-1} className="feed" data-drop={drop ? '1' : undefined} aria-label={t('header.title')} aria-busy={!!live}
          onScroll={(e) => {
            const el = e.currentTarget
            const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120
            stick.current = near
            setAway(!near)
          }}
          onDragOver={(e) => { if (files.enabled && !viewing) { e.preventDefault(); setDrop(true) } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(false) }}
          onDrop={(e) => { e.preventDefault(); setDrop(false); if (!viewing) void files.add(e.dataTransfer.files) }}
        >
          <div className="feed-in">
            {loadState === 'loading' && <div className="hush--mid"><Wait text={t('chat.hydrating')} /></div>}
            {loadState === 'failed' && <Failed title={t('toasts.context_load_failed')} error={loadError} onRetry={() => void load()} />}

            {ready && empty && !live && (viewing
              ? <Empty mid title={t('ui.empty_past')} />
              : (
                <div className="hello">
                  <span className="hello-face"><img src="/img/adam-480.webp" width={168} height={210} alt="" /></span>
                  <p>{t('chat.empty_greeting')}</p>
                  <p>{t('header.motto')}</p>
                </div>
              ))}

            {ready && query && shown.length === 0 && <Empty mid title={t('search.not_found', { query: search })} />}

            {ready && shown.map((m, i) => {
              const last = !query && i === shown.length - 1
              return (
                <React.Fragment key={m.id ?? `n${i}`}>
                <MessageBubble
                  key={m.id ?? `n${i}`} role={m.role} content={m.content} messageId={m.id}
                  feedback={m.feedback} onFeedback={viewing ? undefined : rate}
                  attachments={m.attachments} hodMysli={m.hod_mysli} varianty={m.varianty}
                  streaming={last && !!live?.started}
                  onRegenerate={last && m.role === 'assistant' && m.id && !viewing && !live && !frozen?.is_frozen ? regenerate : undefined}
                />
                {m.role === 'user' && m.content.trim() && m.content !== FILES_ONLY && <ShareToRod text={m.content} />}
                </React.Fragment>
              )
            })}

            {live && !live.started && !query && (
              <div className="msg">
                <AdamName />
                {live.mysli.length > 0
                  ? <HodMysli items={live.mysli} live tokens={live.thinkTokens} rate={live.thinkRate} />
                  : <Wait text={live.status || t('typing.adam_thinking')} />}
              </div>
            )}
            {live?.started && live.answerTokens > 0 && (
              <p className="muted num" aria-hidden="true">
                {t('hodMysli.answerToks', { n: live.answerTokens.toLocaleString(i18n.language) })}
                {live.answerRate > 0 && ` · ${t('hodMysli.toksPerSec', { n: live.answerRate })}`}
              </p>
            )}

            {failure && !live && (isPaywall(failure.error)
              ? <Paywall error={failure.error} />
              : (
                <Failed
                  title={t(failure.lost ? 'ui.answer_lost' : 'ui.not_sent')} error={failure.error}
                  onRetry={failure.lost ? () => void load() : undefined}
                />
              ))}
          </div>
        </main>
        {away && !empty && (
          <button type="button" className="ico to-end" onClick={toEnd} aria-label={t('chat.scroll_down')} title={t('chat.scroll_down')}><Icon name="toEnd" /></button>
        )}
      </div>

      {!viewing && (frozen?.is_frozen ? (
        <div className="comp-box" role="status">
          <div className="note">
            <h3>{t('frozen.title')}</h3>
            <p>{frozen.frozen_reason ? `${t('frozen.reason_prefix')} ${frozen.frozen_reason}` : t('frozen.no_reason')}</p>
          </div>
        </div>
      ) : (
        <ChatComposer
          value={input} onChange={setInput} onSend={send} onStop={live ? interrupt : undefined} onVoice={() => setVoice(true)}
          hold={offline || Boolean(pending)} note={offline ? offlineNote : undefined}
          files={files} placeholder={t('chat.input_placeholder')} disabled={loadState === 'loading'}
        />
      ))}
      {/* Сказанное голосом бэкенд пишет в ту же нить — закрыли окно, показываем. */}
      {voice && <VoiceModal onClose={() => { setVoice(false); if (!live) void load(true) }} />}
    </DomShell>
  )
}
