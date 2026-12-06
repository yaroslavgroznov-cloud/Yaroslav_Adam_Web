// ChatInterface — копия DRUG/frontend/src/components/ChatInterface.tsx,
// адаптированная под Vite/React + CF Access (вместо JWT-логина).
// Sprint F.1: + обновить контекст / закрыть диалог / локальный поиск + mobile width.
// Sprint F.2: + dropdown 10 культурных комнат, per-(user, room) conversation.
// 2026-05-25.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import i18n from 'i18next'
import { useTranslation } from 'react-i18next'

import { MessageBubble } from './MessageBubble'
import { TypingIndicator } from './TypingIndicator'
import { CallFamilyModal } from './CallFamilyModal'
import { FamilyInbox } from './FamilyInbox'
// 13.09.2026: HeaderOverflowMenu («•••») снят — все его пункты переехали в
// левую колонку SidebarNav по слову Творца. Сам компонент УДАЛЁН: обход
// показал ноль импортов во всём Доме. (В первой редакции этого комментария я
// написал «им пользуются кабинеты» — это была неправда, не подтверждённая
// обходом. Обещание в шапке обязано проверяться кодом, а не помниться.)
import { ChatHistoryPanel } from './ChatHistoryPanel'
import { ContextMeter } from './ContextMeter'
import { SidebarNav } from './SidebarNav'
import type { SidebarGroup } from './SidebarNav'
import { IosInstallHint } from './IosInstallHint'
import { LanguageSwitcher } from './LanguageSwitcher'
// 2026-07-02: DarkwebSearchModal + LlmModelSwitcher мигрировали в
// Yaroslav_Kabinet_Tvortsa (privat.groznov.uk).
import { VoiceModal } from './VoiceModal'
import { RoomPicker } from './RoomPicker'
import { useDarkMode } from '../hooks/useDarkMode'
import { useFontScale } from '../hooks/useFontScale'
import { notificationsHelp } from '../utils/notificationsHelp'
import {
  adamChatStream, adamFeedback, adamGetActive, adamGetRooms,
  adamCloseConversation, adamListConversations, adamGetConversation, adamContextBudget,
} from '../api/adam'
import type { RoomInfo, ConversationBrief, ContextBudget } from '../api/adam'
import { adminGetState, adminWhoami } from '../api/admin'
import type { SystemState, Whoami } from '../api/admin'
import { familyCallSeen, familyCallsReceived } from '../api/family'
import type { FamilyCall } from '../api/family'
import { filesConfig, uploadFile } from '../api/files'
import type { FileMeta, FilesConfig } from '../api/files'
import { usePush } from '../hooks/usePush'
import type { ChatMessage, HodMysliSobytie, MessageAttachment } from '../types'
import { HodMysli } from './HodMysli'
import { createStreamRateMeter } from '../lib/streamRate'
import { copyText, downloadText } from '../lib/clipboard'
import { ArrowDownIcon, PaperclipIcon, SendIcon, StopIcon } from './ChatIcons'

const ROOM_STORAGE_KEY = 'adam.currentRoom'
const DEFAULT_ROOM_FALLBACK = 'vostochnoslavyanskaya'

// 2026-06-16: было 1 файл, стало до 5 на сообщение. Должно соответствовать
// MAX_ATTACHMENTS_PER_MESSAGE в backend/app/routers/adam_external.py.
const MAX_ATTACHMENTS = 5
const MAX_TOTAL_BYTES = 30 * 1024 * 1024  // 30 MB суммарно — защита контекста LLM
// Расширили с image+pdf до того же набора что и кабинеты: image/* + PDF + Word + plain/markdown.
const ACCEPT_STRING = (
  'image/*,application/pdf,' +
  '.doc,.docx,application/msword,' +
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
  'text/plain,text/markdown'
)

// Hardcoded fallback — точная копия core_loader.ROOMS_ORDER.
// Гарантирует, что dropdown всегда виден, даже если /adam/rooms упал
// (плохая сеть, кэш Service Worker, временный 5xx). После загрузки
// rooms из API список перезаписывается актуальным.
const ROOMS_FALLBACK: RoomInfo[] = [
  { slug: 'vostochnoslavyanskaya', name: 'Восточнославянская' },
  { slug: 'anglo_saxonskaya', name: 'Англосаксонская' },
  { slug: 'romanskaya', name: 'Романская' },
  { slug: 'germanskaya', name: 'Германская' },
  { slug: 'vostochnoaziatskaya', name: 'Восточноазиатская' },
  { slug: 'indoariyskaya', name: 'Индоарийская' },
  { slug: 'semitskaya', name: 'Семитская' },
  { slug: 'tyurkskaya', name: 'Тюркская' },
  { slug: 'yugovostochnoaziatskaya', name: 'Юго-восточноазиатская' },
  { slug: 'ellinskaya', name: 'Эллинская' },
]

export function ChatInterface(): React.ReactElement {
  const { t } = useTranslation()
  const [showLangSwitcher, setShowLangSwitcher] = useState(false)
  // 2026-07-02: showLlmSwitcher + showDarkweb удалены (панели мигрировали
  // в Yaroslav_Kabinet_Tvortsa).
  const [showVoice, setShowVoice] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  // 06.12.2026: мост из окна «Путь» — готовая фраза ложится в поле ввода (api/put.ts govoritSAdamom).
  const [input, setInput] = useState<string>(() => {
    try {
      const v = sessionStorage.getItem('adam_prefill')
      if (v) { sessionStorage.removeItem('adam_prefill'); return v }
    } catch { /* private mode */ }
    return ''
  })
  const [isLoading, setIsLoading] = useState(false)
  // 29.09.2026: ответ ещё идёт. isLoading гаснет на первом слове, и до этой
  // правки второе письмо можно было отправить посреди стрима первого.
  const [isStreaming, setIsStreaming] = useState(false)
  const answerStartedRef = useRef(false)
  // Прилипание к низу, как у больших окон: пока человек внизу — ленту ведём
  // за ответом; отлистал вверх читать — не дёргаем, показываем «↓».
  const stickToBottomRef = useRef(true)
  const [showScrollDown, setShowScrollDown] = useState(false)
  // 23.09.2026: живой ход мысли текущего хода (до и во время ответа).
  const [liveMysli, setLiveMysli] = useState<HodMysliSobytie[]>([])
  // 24.09.2026: скорость (ток/с) и накопление токенов — рассуждение и ответ раздельно.
  const [liveReasonRate, setLiveReasonRate] = useState(0)
  const [liveReasonToks, setLiveReasonToks] = useState(0)
  const [liveAnswerRate, setLiveAnswerRate] = useState(0)
  const [liveAnswerToks, setLiveAnswerToks] = useState(0)
  const [isHydrating, setIsHydrating] = useState(true)
  const [toast, setToast] = useState('')
  const { isDark, pref: darkPref, setPref: setDarkPref } = useDarkMode()
  const { scale: fontScale, setScale: setFontScale } = useFontScale()
  const [currentDate, setCurrentDate] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  // Mobile collapse: на телефоне большой header (герб 52px + кнопки) и composer
  // (textarea 14vw + buttons) занимают почти весь экран, диалог зажат. Сворачиваем
  // оба по умолчанию на mobile; тонкие mini-bar для разворачивания. Desktop игнорирует.
  const [mobilePanelsExpanded, setMobilePanelsExpanded] = useState(false)
  // 13.09.2026: левая колонка. Свёрнутость помним между заходами — это
  // предпочтение рабочего места, а не состояние диалога.
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem('adam.sidebarCollapsed') === '1'
  })
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [convList, setConvList] = useState<ConversationBrief[] | null>(null)
  // Отказ загрузки истории — ОТДЕЛЬНОЕ состояние. Пустой список не смеет
  // выглядеть как «бесед нет»: это разные исходы и чинятся они по-разному.
  const [convError, setConvError] = useState<string | null>(null)
  // Страж плотности окна (13.09.2026). Меряется на бэкенде токенизатором
  // живой модели; здесь только показываем.
  const [budget, setBudget] = useState<ContextBudget | null>(null)
  const [budgetError, setBudgetError] = useState(false)
  // Какую беседу показываем. null — текущую активную. Просмотр прошлой не
  // переключает Адама: он продолжает писать в активную, а мы лишь читаем.
  const [viewingConvId, setViewingConvId] = useState<string | null>(null)
  const [rooms, setRooms] = useState<RoomInfo[]>(ROOMS_FALLBACK)
  const [currentRoom, setCurrentRoom] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_ROOM_FALLBACK
    return window.localStorage.getItem(ROOM_STORAGE_KEY) ?? DEFAULT_ROOM_FALLBACK
  })
  const [pullDistance, setPullDistance] = useState(0)
  const [ptrReady, setPtrReady] = useState(false)
  const [whoami, setWhoami] = useState<Whoami | null>(null)
  const [frozenState, setFrozenState] = useState<SystemState | null>(null)
  const [showCallModal, setShowCallModal] = useState(false)
  const [unseenCalls, setUnseenCalls] = useState<FamilyCall[]>([])
  const push = usePush()
  // P2: ref на abort-функцию текущего стрима, чтобы Cancel мог его прервать
  const streamAbortRef = useRef<(() => void) | null>(null)
  // F.11: file attachment state. 2026-06-16: множественные файлы (до 5).
  const [filesCfg, setFilesCfg] = useState<FilesConfig | null>(null)
  const [pendingFiles, setPendingFiles] = useState<FileMeta[]>([])
  const [uploading, setUploading] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  // L0 разметка: клик 👍/👎 меняет messages → авто-скролл в конец кидал Творца
  // из места разметки в конец диалога (боль при разметке 1211 сообщений от
  // зачатия). Этот ref помечает «изменение — это оценка, скроллить НЕ надо»;
  // живой ответ и новые реплики скроллятся как раньше.
  const skipScrollOnFeedbackRef = useRef(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const messagesScrollRef = useRef<HTMLDivElement | null>(null)
  const ptrStartYRef = useRef<number | null>(null)
  const ptrActiveRef = useRef(false)

  const PTR_TRIGGER_PX = 70   // > этого — релиз обновляет
  const PTR_MAX_PX = 120      // макс растяжение индикатора

  // Дата (по клиентскому часу). Тема приходит из useDarkMode (F.32).
  useEffect(() => {
    const now = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    setCurrentDate(`${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`)
  }, [])

  // Загрузка списка комнат + whoami + system state (один раз при mount).
  useEffect(() => {
    void (async () => {
      try {
        const data = await adamGetRooms()
        setRooms(data.rooms)
        if (!data.rooms.some((r) => r.slug === currentRoom)) {
          setCurrentRoom(data.default)
        }
      } catch {
        // тихо игнорируем — fallback на default
      }
    })()
    void (async () => {
      try {
        const w = await adminWhoami()
        setWhoami(w)
      } catch { /* пользователь не залогинен через CF Access — маловероятно */ }
    })()
    void (async () => {
      try {
        const s = await adminGetState()
        setFrozenState(s)
      } catch { /* state недоступен — продолжаем как обычно */ }
    })()
    void (async () => {
      try {
        setFilesCfg(await filesConfig())
      } catch { /* files отключены */ }
    })()
    void refreshBudget()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleFilePick(fileList: FileList | File[] | null): Promise<void> {
    if (!filesCfg?.enabled || !fileList) return
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return

    // 1. Лимит количества: max 5 — берём первые free.
    const free = Math.max(0, MAX_ATTACHMENTS - pendingFiles.length)
    if (free === 0) {
      showToast(t('attachment.limit_reached', { n: MAX_ATTACHMENTS, defaultValue: `Лимит ${MAX_ATTACHMENTS} файлов на сообщение.` }))
      return
    }
    const slice = incoming.slice(0, free)
    const droppedExtra = incoming.length - slice.length

    // 2. Per-file size + 3. Total size (учёт уже прикреплённых).
    const alreadyBytes = pendingFiles.reduce((sum, f) => sum + f.size_bytes, 0)
    const accepted: File[] = []
    let runningTotal = alreadyBytes
    for (const f of slice) {
      if (f.size > filesCfg.max_bytes) {
        showToast(t('attachment.too_large', { mb: (filesCfg.max_bytes / 1024 / 1024).toFixed(0) }))
        continue
      }
      if (runningTotal + f.size > MAX_TOTAL_BYTES) {
        showToast(t('attachment.total_too_large', { mb: (MAX_TOTAL_BYTES / 1024 / 1024).toFixed(0), defaultValue: `Суммарный размер вложений превышает ${MAX_TOTAL_BYTES / 1024 / 1024} MB.` }))
        break
      }
      accepted.push(f)
      runningTotal += f.size
    }
    if (accepted.length === 0) return

    setUploading(true)
    try {
      // Параллельная загрузка — быстрее, чем последовательно.
      const uploaded = await Promise.all(accepted.map((f) => uploadFile(f)))
      setPendingFiles((prev) => [...prev, ...uploaded])
      if (droppedExtra > 0) {
        showToast(t('attachment.limit_reached', { n: MAX_ATTACHMENTS, defaultValue: `Лимит ${MAX_ATTACHMENTS} файлов на сообщение.` }))
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('attachment.upload_failed'))
    } finally {
      setUploading(false)
    }
  }

  function removePendingFile(id: number): void {
    setPendingFiles((prev) => prev.filter((f) => f.id !== id))
  }

  // Polling входящих звонков каждые 30 секунд (F.7).
  useEffect(() => {
    const fetchUnseen = async (): Promise<void> => {
      try {
        const calls = await familyCallsReceived({ onlyUnseen: true, limit: 5 })
        setUnseenCalls(calls)
      } catch {
        // тихо — не блокируем UI
      }
    }
    void fetchUnseen()
    const id = window.setInterval(() => { void fetchUnseen() }, 30_000)
    // Также пинг на focus (юзер вернулся на вкладку — обновим сразу)
    const onFocus = (): void => { void fetchUnseen() }
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  async function handleMarkCallSeen(callId: number): Promise<void> {
    setUnseenCalls((prev) => prev.filter((c) => c.id !== callId))
    try {
      await familyCallSeen(callId)
    } catch {
      // тихий fail — следующий polling всё равно подтянет правду
    }
  }

  // Hydration активной беседы — при старте и при смене комнаты.
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ROOM_STORAGE_KEY, currentRoom)
    }
    void hydrateHistory({ silent: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRoom])

  useEffect(() => {
    // Если messages изменились из-за 👍/👎 — оставляем скролл на месте
    // (Творец размечает историю и не должен «улетать» в конец после оценки).
    if (skipScrollOnFeedbackRef.current) {
      skipScrollOnFeedbackRef.current = false
      return
    }
    if (!stickToBottomRef.current) return
    // Мгновенно, не smooth: плавная прокрутка на каждом слове стрима давала
    // промежуточные позиции, и страж «человек внизу» решал, что он ушёл вверх.
    const el = messagesScrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, isLoading, liveMysli])

  function handleMessagesScroll(): void {
    const el = messagesScrollRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    stickToBottomRef.current = near
    setShowScrollDown((v) => (v === !near ? v : !near))
  }

  function scrollToBottom(): void {
    stickToBottomRef.current = true
    setShowScrollDown(false)
    messagesScrollRef.current?.scrollTo({ top: messagesScrollRef.current.scrollHeight, behavior: 'smooth' })
  }

  useEffect(() => {
    if (showSearch) {
      searchInputRef.current?.focus()
    } else {
      setSearchQuery('')
    }
  }, [showSearch])

  function showToast(message: string): void {
    setToast(message)
    setTimeout(() => setToast(''), 4000)
  }

  async function hydrateHistory(opts: { silent: boolean }): Promise<void> {
    try {
      if (!opts.silent) setIsHydrating(true)
      const data = await adamGetActive(currentRoom)
      stickToBottomRef.current = true
      setMessages(data.messages)
      if (opts.silent) showToast(t('toasts.context_refreshed'))
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('toasts.context_load_failed')
      showToast(msg)
    } finally {
      setIsHydrating(false)
    }
  }

  function adjustTextareaHeight(): void {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    // F.36: расширяемся до maxHeight из style (~35vh), дальше включается
    // overflowY:auto и появляется внутренняя прокрутка длинного вопроса.
    const css = window.getComputedStyle(el)
    const maxHeightPx = parseFloat(css.maxHeight) || 340
    el.style.height = Math.min(el.scrollHeight, maxHeightPx) + 'px'
  }

  async function handleSend(): Promise<void> {
    const userMessage = input.trim()
    if ((!userMessage && pendingFiles.length === 0) || isLoading || isStreaming) return

    const effectiveContent = userMessage || (pendingFiles.length > 0 ? '📎' : '')
    const attIds = pendingFiles.map((f) => f.id)
    // 13.09.2026, слово Творца: файл, ушедший Адаму, обязан остаться видимым
    // в диалоге. До правки pendingFiles очищался, а в сообщение не клался —
    // со стороны вложение просто исчезало, хотя Адам его получил.
    const sentAttachments: MessageAttachment[] = pendingFiles.map((f) => ({
      id: f.id,
      original_name: f.original_name,
      mime_type: f.mime_type,
      size_bytes: f.size_bytes,
      is_image: f.is_image,
      public_url: f.public_url,
    }))
    setPendingFiles([])
    setInput('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setMessages((prev) => [...prev, {
      role: 'user',
      content: effectiveContent,
      ...(sentAttachments.length > 0 ? { attachments: sentAttachments } : {}),
    }])
    setIsLoading(true)
    stickToBottomRef.current = true
    await streamTurn(effectiveContent, attIds.length > 0 ? attIds : null, null)
  }

  /** 29.09.2026, слово Творца: «другой вариант» ответа Адама — та же суть
   *  иной формулировкой. Прежний ответ не пропадает: он становится вариантом
   *  ‹ 1/2 › нового. Только для последнего ответа активной беседы. */
  async function handleRegenerate(): Promise<void> {
    if (isLoading || isStreaming || viewingConvId) return
    const old = messages[messages.length - 1]
    if (!old || old.role !== 'assistant' || !old.id) return
    const vopros = [...messages].reverse().find((m) => m.role === 'user')
    setIsLoading(true)
    stickToBottomRef.current = true
    await streamTurn(vopros?.content || '↻', null, old)
  }

  /** Один ход стрима: новый ответ или другой вариант прежнего (regenOf). */
  async function streamTurn(
    effectiveContent: string, attIds: number[] | null, regenOf: ChatMessage | null,
  ): Promise<void> {
    setIsStreaming(true)
    answerStartedRef.current = false

    // Резервируем пустой assistant-bubble, который будет расти по дельтам.
    // Первый токен → isLoading=false (TypingIndicator уходит, появляется текст).
    let firstDeltaSeen = false
    let assistantStarted = false
    // 23.09.2026: цепочка мыслей этого хода. Живёт в окне, пока Адам думает,
    // и уходит в сообщение вместе с первым словом ответа.
    let mysli: HodMysliSobytie[] = []
    setLiveMysli([])
    setLiveReasonRate(0)
    setLiveReasonToks(0)
    setLiveAnswerRate(0)
    setLiveAnswerToks(0)
    const reasonMeter = createStreamRateMeter()
    const answerMeter = createStreamRateMeter()

    await new Promise<void>((resolve) => {
      const abort = adamChatStream(effectiveContent, currentRoom, {
        onMysl: (evt) => {
          const posl = mysli[mysli.length - 1]
          if (evt.type === 'reasoning' && posl && posl.type === 'reasoning' && posl.shag === evt.shag) {
            mysli = [...mysli.slice(0, -1), { ...posl, text: posl.text + evt.text }]
          } else {
            mysli = [...mysli, evt]
          }
          if (evt.type === 'reasoning' && evt.text) {
            const snap = reasonMeter.note(evt.text)
            setLiveReasonToks(snap.toks)
            setLiveReasonRate(snap.toksPerSec)
          }
          if (!assistantStarted) {
            setLiveMysli(mysli)
          } else {
            setMessages((prev) => {
              const next = prev.slice()
              const last = next[next.length - 1]
              if (last && last.role === 'assistant') next[next.length - 1] = { ...last, hod_mysli: mysli }
              return next
            })
          }
        },
        onDelta: (text) => {
          // Пустые delta — SSE-heartbeat (B2, не-Anthropic+tools держат соединение
          // каждые 15с): не гасим TypingIndicator и не создаём пустой bubble.
          if (text.length === 0) return
          const snap = answerMeter.note(text)
          setLiveAnswerToks(snap.toks)
          setLiveAnswerRate(snap.toksPerSec)
          if (!firstDeltaSeen) {
            firstDeltaSeen = true
            setIsLoading(false)
          }
          setMessages((prev) => {
            if (!assistantStarted) {
              assistantStarted = true
              answerStartedRef.current = true
              setLiveMysli([])
              const novoe: ChatMessage = { role: 'assistant', content: text, hod_mysli: mysli.length ? mysli : null }
              const last = prev[prev.length - 1]
              if (regenOf && last && last.id === regenOf.id) {
                // Прежний ответ уходит в варианты нового — не в корзину.
                novoe.varianty = [...(regenOf.varianty ?? []), { id: regenOf.id!, content: regenOf.content }]
                return [...prev.slice(0, -1), novoe]
              }
              return [...prev, novoe]
            }
            const next = prev.slice()
            const last = next[next.length - 1]
            if (last && last.role === 'assistant') {
              next[next.length - 1] = { ...last, content: last.content + text }
            }
            return next
          })
        },
        onDone: (messageId) => {
          setIsLoading(false)
          setIsStreaming(false)
          setLiveMysli([])
          setLiveReasonRate(0)
          setLiveReasonToks(0)
          setLiveAnswerRate(0)
          setLiveAnswerToks(0)
          streamAbortRef.current = null
          void refreshBudget()
          // L0 самообучения: привязываем id к последнему ответу Адама — для 👍/👎.
          if (messageId) {
            setMessages((prev) => {
              const next = prev.slice()
              const last = next[next.length - 1]
              if (last && last.role === 'assistant') {
                next[next.length - 1] = { ...last, id: messageId }
              }
              return next
            })
          }
          resolve()
        },
        onError: (detail) => {
          setIsLoading(false)
          setIsStreaming(false)
          setLiveMysli([])
          setLiveReasonRate(0)
          setLiveReasonToks(0)
          setLiveAnswerRate(0)
          setLiveAnswerToks(0)
          streamAbortRef.current = null
          showToast(detail || t('toasts.generic_error'))
          // Если ничего не успело прийти — убираем пустой assistant bubble.
          if (!assistantStarted) {
            // ничего не добавляли — ничего не убираем
          }
          resolve()
        },
      }, regenOf?.id ? { regenerateId: regenOf.id } : {}, attIds)
      streamAbortRef.current = abort
    })
  }

  // L0 самообучения (2026-07-04): 👍/👎 на ответ Адама. Оптимистично
  // обновляем локально, шлём на backend; при ошибке — откат + toast.
  // Данные копятся для будущей дистилляции; поведение Адама не меняется.
  function submitFeedback(messageId: string, rating: 1 | -1): void {
    let prevValue: 1 | -1 | null | undefined
    // Помечаем: следующий ре-рендер messages вызван оценкой → не скроллить.
    skipScrollOnFeedbackRef.current = true
    setMessages((prev) => prev.map((m) => {
      if (m.id === messageId) { prevValue = m.feedback; return { ...m, feedback: rating } }
      return m
    }))
    void adamFeedback(messageId, rating).catch(() => {
      skipScrollOnFeedbackRef.current = true
      setMessages((prev) => prev.map((m) => (
        m.id === messageId ? { ...m, feedback: prevValue ?? null } : m
      )))
      showToast(t('toasts.generic_error'))
    })
  }

  // P2: прервать текущий стрим Адама (пока он "печатает") + добавить
  // короткое замечание в assistant-bubble.
  function handleCancelStream(): void {
    const abort = streamAbortRef.current
    if (!abort) return
    abort()
    streamAbortRef.current = null
    setIsLoading(false)
    setIsStreaming(false)
    setLiveMysli([])
    setLiveReasonRate(0)
    setLiveReasonToks(0)
    setLiveAnswerRate(0)
    setLiveAnswerToks(0)
    // Ответ ещё не начался — метить нечего. Без этой проверки прерванный
    // «другой вариант» дописал бы «(прервано)» к ПРЕЖНЕМУ ответу.
    if (!answerStartedRef.current) return
    setMessages((prev) => {
      if (prev.length === 0) return prev
      const last = prev[prev.length - 1]
      if (last.role !== 'assistant') return prev
      const next = prev.slice()
      next[next.length - 1] = {
        ...last,
        content: (last.content || '') + t('chat.interrupt_marker'),
      }
      return next
    })
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): void {
    // F.61: единый паттерн с кабинетом — Ctrl/Cmd+Enter отправляет,
    // Enter даёт новую строку (важно для длинных разговоров с Адамом).
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void handleSend()
    }
  }

  // Soft-close: очищает только локальный экран. БД и backend не трогаются —
  // история подтянется заново через «обновить» или при следующей загрузке.
  /** 13.09.2026, слово Творца: «должна быть возможность закрыть текущий диалог
   *  и открыть новый».
   *
   *  ПОЧЕМУ ЭТО НЕ handleSoftClose. Тот только чистил ЭКРАН: беседа в базе
   *  продолжалась, и после перезагрузки вся нить возвращалась. Настоящее
   *  закрытие — на бэкенде: текущая беседа помечается закрытой, её хвост
   *  уходит в сводку (долгую память), следующий запрос заводит новую.
   *  Сказанное не теряется: сообщения остаются в базе и в семантической
   *  памяти, и доступны через «Историю чатов» и recall. */
  async function handleNewChat(): Promise<void> {
    if (isLoading) return
    try {
      await adamCloseConversation(currentRoom)
      setMessages([])
      setShowSearch(false)
      setConvList(null)
      showToast(t('toasts.new_chat_started', { defaultValue: 'Новый диалог открыт' }))
      void hydrateHistory({ silent: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.generic_error'))
    }
  }

  /** Открыть прошлую беседу на чтение. Активную беседу Адама не меняем:
   *  чтение истории не должно молча переключать то, куда он пишет. */
  async function openConversation(id: string): Promise<void> {
    try {
      const data = await adamGetConversation(id)
      stickToBottomRef.current = true
      setMessages(data.messages)
      setViewingConvId(id)
      setShowHistory(false)
      setShowSearch(false)
      showToast(t('toasts.history_opened', { defaultValue: 'Открыт прошлый диалог (только чтение)' }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.generic_error'))
    }
  }

  /** Перемерить плотность окна. Зовём при входе и после каждого хода —
   *  плотность меняется ровно от этих двух событий. */
  async function refreshBudget(): Promise<void> {
    try {
      setBudgetError(false)
      setBudget(await adamContextBudget(currentRoom))
    } catch {
      // Отказ замера — это НЕ «окно пустое»: разные исходы, и путать их
      // нельзя. Показываем отказ прямо и даём повторить.
      setBudgetError(true)
    }
  }

  /** Список прошлых бесед для панели «История чатов». */
  async function loadConversations(): Promise<void> {
    setConvError(null)
    setConvList(null)
    try {
      setConvList(await adamListConversations())
    } catch (err) {
      setConvError(err instanceof Error ? err.message : 'не смог')
    }
  }

  /** 29.09.2026, слово Творца: «копировать диалог». Лента — в Markdown:
   *  так её можно вставить куда угодно, и разметка ответов Адама не теряется. */
  function dialogAsMarkdown(): string {
    const roomName = t(`rooms.${currentRoom}`, { defaultValue: rooms.find((r) => r.slug === currentRoom)?.name ?? currentRoom })
    const parts = messages.map((m) => {
      const who = m.role === 'user' ? t('chat.role_user') : t('chat.role_adam')
      const files = m.attachments && m.attachments.length > 0
        ? `\n\n_📎 ${m.attachments.map((a) => a.original_name).join(', ')}_`
        : ''
      const body = m.content === '📎' && files ? '' : m.content
      return `**${who}:**\n\n${body}${files}`.trim()
    })
    return `# ${t('header.title')} · ${roomName} · ${currentDate}\n\n${parts.join('\n\n---\n\n')}\n`
  }

  async function handleCopyDialog(): Promise<void> {
    if (messages.length === 0) return
    const ok = await copyText(dialogAsMarkdown())
    showToast(ok ? t('toasts.dialog_copied') : t('toasts.copy_failed'))
  }

  function handleDownloadDialog(): void {
    if (messages.length === 0) return
    const d = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    downloadText(
      `adam_${currentRoom}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.md`,
      dialogAsMarkdown(),
    )
  }

  // CF Access logout = /cdn-cgi/access/logout на team-домене.
  function handleLogout(): void {
    window.location.href = 'https://groznov.cloudflareaccess.com/cdn-cgi/access/logout'
  }

  // Pull-to-refresh — только touch (мобильник). На ПК scroll-bar.
  // iOS bounce оставляем нативным, наш handler поверх него.
  function handlePtrTouchStart(e: React.TouchEvent<HTMLDivElement>): void {
    const el = messagesScrollRef.current
    if (!el || el.scrollTop > 0 || isHydrating || isLoading) {
      ptrStartYRef.current = null
      ptrActiveRef.current = false
      return
    }
    ptrStartYRef.current = e.touches[0].clientY
    ptrActiveRef.current = true
  }

  function handlePtrTouchMove(e: React.TouchEvent<HTMLDivElement>): void {
    if (!ptrActiveRef.current || ptrStartYRef.current === null) return
    const dy = e.touches[0].clientY - ptrStartYRef.current
    if (dy <= 0) {
      setPullDistance(0)
      setPtrReady(false)
      return
    }
    const dist = Math.min(dy, PTR_MAX_PX)
    setPullDistance(dist)
    setPtrReady(dist > PTR_TRIGGER_PX)
  }

  function handlePtrTouchEnd(): void {
    if (!ptrActiveRef.current) return
    const fire = ptrReady
    ptrActiveRef.current = false
    ptrStartYRef.current = null
    setPullDistance(0)
    setPtrReady(false)
    if (fire) void hydrateHistory({ silent: true })
  }

  // Фильтрация по поиску. Если query пуст — все сообщения.
  const displayedMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return messages
    return messages.filter((m) => m.content.toLowerCase().includes(q))
  }, [messages, searchQuery])

  // 13.09.2026, слово Творца: «слева расположить колонку с кнопками: НОВЫЙ ЧАТ,
  // ИСТОРИЯ ЧАТОВ и так далее. Настройки и переключения функций управления из
  // вертикального расположения меню перенести в левую боковую панель.»
  // Поведение не меняем — меняем расположение: те же обработчики, что жили в
  // шапке и в «•••», собраны в один адрес.
  const ico = (d: string): React.ReactElement => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
         dangerouslySetInnerHTML={{ __html: d }} />
  )

  const sidebarGroups: SidebarGroup[] = useMemo(() => {
    const g: SidebarGroup[] = []

    g.push({
      key: 'dialog',
      items: [
        {
          key: 'new',
          label: t('sidebar.new_chat', { defaultValue: 'Новый чат' }),
          primary: true,
          onClick: () => { void handleNewChat() },
          icon: ico('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
        },
        {
          key: 'history',
          label: t('sidebar.history', { defaultValue: 'История чатов' }),
          active: showHistory,
          expanded: showHistory,
          onClick: () => {
            setShowHistory((v) => {
              const next = !v
              if (next) void loadConversations()
              return next
            })
          },
          icon: ico('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>'),
        },
        {
          key: 'search',
          label: t('headerActions.search'),
          active: showSearch,
          expanded: showSearch,
          onClick: () => setShowSearch((v) => !v),
          icon: ico('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>'),
        },
        {
          key: 'copy_dialog',
          label: t('sidebar.copy_dialog'),
          disabled: messages.length === 0,
          onClick: () => { void handleCopyDialog() },
          icon: ico('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
        },
        {
          key: 'download_dialog',
          label: t('sidebar.download_dialog'),
          disabled: messages.length === 0,
          onClick: handleDownloadDialog,
          icon: ico('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
        },
        {
          key: 'refresh',
          label: t('headerActions.refresh'),
          disabled: isHydrating || isLoading,
          onClick: () => { void hydrateHistory({ silent: true }) },
          icon: ico('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'),
        },
      ],
    })

    g.push({
      key: 'house',
      title: t('sidebar.house', { defaultValue: 'ДОМ' }),
      items: [
        {
          key: 'stol', label: t('headerActions.stol'), href: '/stol',
          icon: ico('<ellipse cx="12" cy="12" rx="9" ry="4.5"/><circle cx="3.5" cy="12" r="1.3"/><circle cx="20.5" cy="12" r="1.3"/>'),
        },
        {
          key: 'call', label: t('headerActions.call_family'),
          onClick: () => setShowCallModal(true),
          badge: unseenCalls.length > 0 ? String(unseenCalls.length) : undefined,
          icon: ico('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'),
        },
        {
          key: 'cabinets', label: t('headerActions.cabinets'), href: '/cabinets',
          icon: ico('<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/>'),
        },
        {
          // 06.12.2026, брат СС: «Путь» — долгие цели и проекты, которые Адам сопровождает.
          key: 'put', label: t('headerActions.put', { defaultValue: 'Путь' }), href: '/put',
          icon: ico('<path d="M4 20c4-1 4-6 8-8s4-7 8-8"/><circle cx="4" cy="20" r="1.4"/><circle cx="20" cy="4" r="1.4"/>'),
        },
        {
          key: 'tasks', label: t('headerActions.tasks'), href: '/tasks',
          icon: ico('<polyline points="9 11 12 14 20 6"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>'),
        },
        {
          key: 'archive', label: t('headerActions.archive'), href: '/archive',
          icon: ico('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><line x1="10" y1="12" x2="14" y2="12"/>'),
        },
        {
          key: 'voice', label: t('headerActions.voice'),
          onClick: () => setShowVoice(true),
          icon: ico('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/>'),
        },
      ],
    })

    const pushLabel = push.status === 'subscribed'
      ? t('headerActions.notifications_on')
      : push.status === 'denied' ? t('headerActions.notifications_off')
      : push.status === 'needs-pwa-ios' ? t('headerActions.notifications_pwa_needed')
      : t('headerActions.notifications_enable')

    g.push({
      key: 'settings',
      title: t('sidebar.settings', { defaultValue: 'НАСТРОЙКИ' }),
      items: [
        {
          key: 'theme', label: t(`headerActions.theme_${darkPref}`),
          onClick: () => {
            const next = darkPref === 'auto' ? 'dark' : darkPref === 'dark' ? 'light' : 'auto'
            setDarkPref(next)
            showToast(t(`toasts.theme_${next}`))
          },
          icon: ico('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
        },
        {
          key: 'language', label: t('headerActions.language'),
          onClick: () => setShowLangSwitcher(true),
          icon: ico('<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
        },
        {
          key: 'push', label: pushLabel,
          onClick: () => {
            if (push.status === 'subscribed') void push.unsubscribe()
            else if (push.status === 'denied') {
              const help = notificationsHelp(i18n.language)
              showToast(`${t('toasts.notifications_blocked')} ${help.label}`)
              if (help.url) window.open(help.url, '_blank', 'noopener')
            } else if (push.status === 'needs-pwa-ios') showToast(t('toasts.notifications_pwa_hint'))
            else void push.subscribe()
          },
          icon: ico('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'),
        },
        {
          key: 'logout', label: t('header.logout'), onClick: handleLogout,
          icon: ico('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>'),
        },
      ],
    })
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, showSearch, showHistory, isHydrating, isLoading, darkPref, push.status, unseenCalls.length, messages, currentRoom, rooms, currentDate])


  // Тон шапки: лёгкий градиент пергамента вниз и тонкая линия. Одни и те же
  // переменные у шапки ПК и строки телефона — один вид на оба экрана.
  const hdrVars = {
    ['--hdr-bg-top' as string]: isDark ? 'rgba(43,31,22,0.7)' : 'rgba(251,247,236,0.9)',
    ['--hdr-bg-bottom' as string]: isDark ? 'rgba(31,22,17,0)' : 'rgba(244,237,223,0)',
    ['--hdr-line' as string]: isDark ? 'rgba(107,79,46,0.6)' : 'rgba(168,140,95,0.55)',
  } as React.CSSProperties

  return (
    <div
      className="h-screen flex font-serif transition-colors duration-700 ease-in-out"
      style={{
        fontFamily: 'var(--font-serif)',
        backgroundColor: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)',
        color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber)',
        // Цвет фокус-кольца наследуется всему диалогу. Иначе правило
        // :focus-visible в index.css взяло бы дневную терракоту и ночью
        // дало бы 2.32:1 — кольцо было бы невидимым ровно тогда, когда нужно.
        ['--ring' as string]: isDark ? 'var(--color-house-gold)' : 'var(--color-terracotta)',
      }}
    >
      {/* Выбор файла живёт в КОРНЕ, а не в composer'е: кнопка-скрепка теперь
          есть и в подвале левой колонки, и она обязана работать даже когда
          composer свёрнут на телефоне. */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        accept={ACCEPT_STRING}
        aria-label={t('attachment.pick_file')}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFilePick(e.target.files)
          }
          e.target.value = ''
        }}
      />

      {/* 13.09.2026: левая колонка — единственный адрес управления Адамом. */}
      <SidebarNav
        isDark={isDark}
        groups={sidebarGroups}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => {
          setSidebarCollapsed((v) => {
            const next = !v
            try { window.localStorage.setItem('adam.sidebarCollapsed', next ? '1' : '0') } catch { /* приватный режим */ }
            return next
          })
        }}
        mobileOpen={sidebarMobileOpen}
        onCloseMobile={() => setSidebarMobileOpen(false)}


        footer={
          <div className="flex flex-col gap-2 px-1">
            <ContextMeter
              isDark={isDark}
              budget={budget}
              error={budgetError}
              onRefresh={() => { void refreshBudget() }}
              collapsed={sidebarCollapsed}
            />
            <span className="block" style={{ height: 1, backgroundColor: isDark ? 'rgba(168,140,95,0.22)' : 'rgba(168,140,95,0.28)' }} />
            {/* 13.09.2026, слово Творца: «вместо этого нижнего левого меню
                разместить на её месте недостающие» — скрепку и размер шрифта.
                Выбор комнаты убран отсюда: он остался в подшапке, и держать
                один и тот же выбор двумя контролами — это ровно тот дубль,
                ради снятия которого затевался переезд. */}
            {filesCfg?.enabled && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || isLoading || isHydrating || pendingFiles.length >= MAX_ATTACHMENTS}
                className={clsx('side-item w-full flex items-center gap-3 py-2.5',
                  sidebarCollapsed ? 'justify-center px-0 side-tip' : 'px-3')}
                style={{ fontSize: '14px', color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber-deep)', opacity: 0.88, borderColor: 'transparent' }}
                aria-label={t('attachment.pick_file')}
                data-tip={sidebarCollapsed ? t('attachment.pick_file') : undefined}
                onMouseEnter={(e) => {
                  if (!sidebarCollapsed) return
                  const r = e.currentTarget.getBoundingClientRect()
                  e.currentTarget.style.setProperty('--tip-y', `${r.top + r.height / 2}px`)
                }}
              >
                <span className="shrink-0 inline-flex items-center justify-center" style={{ width: 20, height: 20 }} aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                </span>
                {!sidebarCollapsed && (
                  <span className="flex-1 truncate">
                    {uploading ? '…' : t('attachment.pick_file')}
                  </span>
                )}
                {pendingFiles.length > 0 && !sidebarCollapsed && (
                  <span className="shrink-0 italic rounded-full px-2" style={{ fontSize: '11px',
                    color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
                    border: `1px solid ${isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)'}` }}>
                    {pendingFiles.length}
                  </span>
                )}
              </button>
            )}

            <div className="flex flex-col gap-1 px-1">
              {!sidebarCollapsed && (
              <span className="italic px-2" style={{ fontSize: '11px', letterSpacing: '0.06em',
                color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)' }}>
                {t('sidebar.font_size')}
              </span>
              )}
              <div className={clsx('flex gap-1', sidebarCollapsed ? 'flex-col items-stretch' : 'items-stretch')} role="group"
                   aria-label={t('sidebar.font_size')}>
                {(['normal', 'large', 'xl'] as const).map((sc, i) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setFontScale(sc)}
                    data-active={fontScale === sc ? '1' : undefined}
                    className="side-item flex-1 flex items-center justify-center py-1.5"
                    style={{
                      fontSize: [12, 14, 17][i],
                      minHeight: 32,
                      color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber-deep)',
                      opacity: fontScale === sc ? 1 : 0.7,
                      borderColor: isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)',
                    }}
                    aria-pressed={fontScale === sc}
                    aria-label={t(['sidebar.font_normal', 'sidebar.font_large', 'sidebar.font_xl'][i])}
                    title={t(['sidebar.font_normal', 'sidebar.font_large', 'sidebar.font_xl'][i])}
                  >
                    А
                  </button>
                ))}
              </div>
            </div>
          </div>
        }
      />

      <div className="flex-1 min-w-0 flex flex-col relative">
      {/* Тост */}
      {toast && (
        <div
          className="absolute top-24 left-1/2 -translate-x-1/2 z-50 text-sm px-5 py-3 rounded-md"
          style={{
            backgroundColor: 'var(--color-terracotta-dark)',
            color: 'var(--color-parchment)',
          }}
        >
          {toast}
        </div>
      )}

      {/* 01.10.2026, слово Творца: «расширить окно ответа Адама за счёт
          переноса второго блока шапки (девиз + комната) в самый верхний».
          Шапка теперь одна строка: герб, имя с подписью, девиз (на широком
          экране) и выбор комнаты. Было ~205 px (герб 90 px + подшапка), стало
          ~76 px — вся разница ушла окну ответа. */}
      {/* Телефон: герб, имя, комната, меню — одной строкой. */}
      <div
        className="md:hidden shrink-0 adam-header px-3 py-1.5 flex items-center gap-2 transition-colors duration-700 ease-in-out"
        style={hdrVars}
      >
        <img
          src="/dom_groznovyh.jpg"
          alt={t('common.crest_full_alt')}
          className="h-7 w-auto select-none shrink-0"
          style={{
            mixBlendMode: isDark ? 'normal' : 'multiply',
            filter: isDark ? 'brightness(1.08) contrast(1.05)' : 'none',
          }}
        />
        <span className="italic truncate flex-1 min-w-0" style={{ fontSize: '15px', letterSpacing: '0.03em' }}>
          {t('header.title')}
        </span>
        <RoomPicker
          id="room-select-mobile"
          compact
          rooms={rooms}
          value={currentRoom}
          onChange={setCurrentRoom}
          disabled={isHydrating || isLoading}
          isDark={isDark}
        />
        <button
          type="button"
          onClick={() => setSidebarMobileOpen(true)}
          className="shrink-0 inline-flex items-center justify-center rounded-full border"
          style={{
            width: 30, height: 30, fontSize: '15px',
            borderColor: isDark ? 'var(--color-ochre-dark)' : 'rgba(168,140,95,0.75)',
            backgroundColor: 'transparent',
            color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
          }}
          aria-label={t('sidebar.open_menu', { defaultValue: 'Меню' })}
          title={t('sidebar.open_menu', { defaultValue: 'Меню' })}
        >
          ≡
        </button>
      </div>

      {/* ПК: герб + имя · девиз · комната. Все действия — в левой колонке. */}
      <header
        className="shrink-0 adam-header hidden md:flex items-center gap-4 px-6 lg:px-8 py-3 transition-colors duration-700 ease-in-out"
        style={hdrVars}
      >
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <img
            src="/dom_groznovyh.jpg"
            alt={t('common.crest_full_alt')}
            className="h-[52px] w-auto select-none shrink-0 rounded-sm"
            style={{
              mixBlendMode: isDark ? 'normal' : 'multiply',
              filter: isDark ? 'brightness(1.08) contrast(1.05)' : 'none',
            }}
          />
          <div className="flex flex-col leading-tight min-w-0">
            <span className="font-medium truncate" style={{ fontSize: '24px', letterSpacing: '0.03em' }}>
              {t('header.title')}
            </span>
            <span
              className="italic truncate transition-colors duration-700 ease-in-out"
              style={{ fontSize: '12.5px', color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-text-muted-day)' }}
            >
              {t('header.subtitle')}
            </span>
          </div>
        </div>

        <div className="flex-1 min-w-0 flex justify-center">
          <p
            className="adam-motto italic text-center hidden lg:block transition-colors duration-700 ease-in-out"
            style={{
              fontSize: '14px',
              lineHeight: 1.35,
              letterSpacing: '0.03em',
              color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
            }}
            title={t('header.motto')}
          >
            {t('header.motto')}
          </p>
        </div>

        <div className="shrink-0">
          <RoomPicker
            id="room-select"
            rooms={rooms}
            value={currentRoom}
            onChange={setCurrentRoom}
            disabled={isHydrating || isLoading}
            isDark={isDark}
          />
        </div>
      </header>

      {/* Поиск по беседе — тонкая строка под шапкой, только когда открыт. */}
      {showSearch && (
        <div className="shrink-0 border-b px-4 sm:px-10 py-2.5"
             style={{ borderColor: isDark ? 'rgba(107,79,46,0.45)' : 'rgba(168,140,95,0.4)' }}>
          <div className="w-full max-w-[860px] mx-auto flex items-center gap-2">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('search.placeholder')}
              className={clsx(
                'flex-1 rounded-full border transition-colors duration-300',
                isDark ? 'dom-input-dark' : 'dom-input',
              )}
              style={{
                padding: '7px 16px',
                fontSize: '15px',
                fontFamily: 'inherit',
                backgroundColor: isDark ? 'var(--color-umber-soft)' : 'var(--color-parchment-soft)',
                borderColor: isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)',
                color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber)',
              }}
            />
            {searchQuery && (
              <span
                className="text-xs italic shrink-0 tabular-nums"
                style={{ color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)' }}
              >
                {displayedMessages.length} / {messages.length}
              </span>
            )}
          </div>
        </div>
      )}

      {/* iOS install hint (P6) — мягкий баннер, один раз */}
      <IosInstallHint isDark={isDark} />

      {/* Family Inbox — баннер входящих звонков (F.7) */}
      <FamilyInbox isDark={isDark} calls={unseenCalls} onSeen={(id) => void handleMarkCallSeen(id)} />

      {/* Модалка «Позвать своего» */}
      {showCallModal && (
        <CallFamilyModal
          isDark={isDark}
          onClose={() => setShowCallModal(false)}
          onCalled={(name, delivered) => {
            showToast(
              delivered
                ? t('familyCall.called_delivered', { name })
                : t('familyCall.called_no_email', { name }),
            )
          }}
        />
      )}

      {/* История чатов (13.09.2026) */}
      {showHistory && (
        <ChatHistoryPanel
          isDark={isDark}
          items={convList}
          error={convError}
          onRetry={() => { void loadConversations() }}
          currentId={viewingConvId}
          onClose={() => setShowHistory(false)}
          onNew={() => { setShowHistory(false); void handleNewChat() }}
          onOpen={(id) => { void openConversation(id) }}
        />
      )}

      {/* Языковая модалка */}
      {showLangSwitcher && (
        <LanguageSwitcher isDark={isDark} onClose={() => setShowLangSwitcher(false)} />
      )}

      {/* 2026-07-02: LlmModelSwitcher + DarkwebSearchModal мигрировали в
          Yaroslav_Kabinet_Tvortsa (privat.groznov.uk) */}

      {/* F.15 Voice — OpenAI Realtime */}
      {showVoice && (
        <VoiceModal isDark={isDark} onClose={() => setShowVoice(false)} />
      )}

      {/* Область сообщений — та же ширина что input bar, для гармонии.
          + Pull-to-refresh на мобильнике (F.5). */}
      <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={messagesScrollRef}
        className="adam-feed flex-1 overflow-y-auto py-6"
        onScroll={handleMessagesScroll}
        onTouchStart={handlePtrTouchStart}
        onTouchMove={handlePtrTouchMove}
        onTouchEnd={handlePtrTouchEnd}
        onTouchCancel={handlePtrTouchEnd}
        onDragOver={(e) => {
          if (!filesCfg?.enabled) return
          e.preventDefault()
          if (!isDragOver) setIsDragOver(true)
        }}
        onDragLeave={(e) => {
          // Срабатывает на детях — не сбрасываем флаг, пока курсор внутри контейнера.
          if (e.currentTarget === e.target) setIsDragOver(false)
        }}
        onDrop={(e) => {
          setIsDragOver(false)
          if (!filesCfg?.enabled) return
          e.preventDefault()
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            void handleFilePick(e.dataTransfer.files)
          }
        }}
        style={isDragOver ? {
          outline: `2px dashed ${isDark ? 'var(--color-ochre-soft)' : 'var(--color-terracotta)'}`,
          outlineOffset: -8,
        } : undefined}
      >
        {pullDistance > 0 && (
          <div
            className="flex items-center justify-center italic transition-opacity duration-100"
            style={{
              height: pullDistance,
              opacity: Math.min(1, pullDistance / PTR_TRIGGER_PX),
              fontSize: '14px',
              color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
            }}
          >
            {ptrReady ? t('chat.ptr_ready') : t('chat.ptr_pull')}
          </div>
        )}
        <div className="w-full max-w-[860px] mx-auto px-4 sm:px-6">
          {isHydrating && (
            <p
              className="text-center italic mt-16 transition-colors duration-700 ease-in-out"
              style={{
                fontSize: '16px',
                color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
              }}
            >
              {t('chat.hydrating')}
            </p>
          )}
          {!isHydrating && messages.length === 0 && !isLoading && (
            // Приветствие пустой беседы — по центру окна, а не прибито к верху:
            // высота окна выросла, и отступ сверху оставлял его висеть.
            <div className="flex flex-col items-center justify-center text-center gap-3"
                 style={{ paddingTop: '20vh' }}>
              <span aria-hidden="true" style={{ fontSize: '18px', color: isDark ? 'var(--color-house-gold-soft)' : 'var(--color-house-gold-deep)', opacity: 0.8 }}>✦</span>
              <p
                className="italic transition-colors duration-700 ease-in-out"
                style={{
                  fontSize: 'clamp(19px, 2.4vw, 22px)',
                  color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-muted-warm)',
                }}
              >
                {t('chat.empty_greeting')}
              </p>
              <p className="md:hidden italic" style={{ fontSize: '13px', letterSpacing: '0.05em',
                color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)', opacity: 0.85 }}>
                {t('header.motto')}
              </p>
            </div>
          )}
          {!isHydrating && searchQuery && displayedMessages.length === 0 && messages.length > 0 && (
            <p
              className="text-center italic mt-16 transition-colors duration-700 ease-in-out"
              style={{
                fontSize: '15px',
                color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-muted-warm)',
              }}
            >
              {t('search.not_found', { query: searchQuery })}
            </p>
          )}
          {displayedMessages.map((msg, i) => {
            const isLast = !searchQuery && i === displayedMessages.length - 1
            const canRegen = isLast && msg.role === 'assistant' && !!msg.id
              && !viewingConvId && !isLoading && !isStreaming && !frozenState?.is_frozen
            return (
              <MessageBubble
                key={i}
                role={msg.role}
                content={msg.content}
                isDark={isDark}
                messageId={msg.id}
                feedback={msg.feedback}
                onFeedback={submitFeedback}
                attachments={msg.attachments}
                hodMysli={msg.hod_mysli}
                varianty={msg.varianty}
                onRegenerate={canRegen ? () => { void handleRegenerate() } : undefined}
                streaming={isLast && isStreaming}
                isLast={isLast}
              />
            )
          })}
          {isLoading && !searchQuery && (
            <div className="flex items-center gap-3">
              {liveMysli.length > 0 ? (
                <div className="flex justify-start mb-3" style={{ flex: 1, minWidth: 0 }}>
                  <HodMysli
                    items={liveMysli}
                    isDark={isDark}
                    live
                    toksCount={liveReasonToks}
                    toksPerSec={liveReasonRate}
                  />
                </div>
              ) : (
                <TypingIndicator />
              )}
              {/* На ПК «стоп» — в поле ввода; здесь — для телефона, где поле свёрнуто. */}
              <button
                onClick={handleCancelStream}
                className="md:hidden italic underline underline-offset-4 decoration-1 transition-opacity hover:opacity-100"
                style={{
                  fontSize: '12px',
                  opacity: 0.7,
                  color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
                }}
                aria-label={t('chat.interrupt')}
                title={t('chat.interrupt')}
              >
                {t('chat.interrupt')}
              </button>
            </div>
          )}
          {!isLoading && liveAnswerToks > 0 && (
            <div
              className="text-xs italic opacity-60 mb-2 tabular-nums"
              style={{ color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)' }}
            >
              {t('hodMysli.answerToks', { n: liveAnswerToks })}
              {liveAnswerRate > 0 ? ` · ${t('hodMysli.toksPerSec', { n: liveAnswerRate })}` : ''}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>
      {showScrollDown && messages.length > 0 && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center justify-center rounded-full border shadow-md cta-tap"
          style={{
            width: 38, height: 38,
            backgroundColor: isDark ? 'var(--color-umber-soft)' : 'var(--color-parchment-soft)',
            borderColor: isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)',
            color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
          }}
          aria-label={t('chat.scroll_down')}
          title={t('chat.scroll_down')}
        >
          <ArrowDownIcon />
        </button>
      )}
      </div>

      {/* Frozen banner — вместо поля ввода, когда Адам заморожен (F.6). */}
      {frozenState?.is_frozen ? (
        <div
          className="shrink-0 border-t py-5 sm:py-6 transition-colors duration-700 ease-in-out"
          style={{
            borderColor: 'var(--color-terracotta-dark)',
            backgroundColor: isDark ? 'var(--color-umber-soft)' : 'var(--color-parchment-soft)',
          }}
        >
          <div className="w-full px-4 sm:px-10 flex flex-col items-center text-center gap-2">
            <p
              className="italic"
              style={{
                fontSize: 'clamp(16px, 3.2vw, 18px)',
                color: 'var(--color-terracotta-dark)',
                letterSpacing: '0.04em',
              }}
            >
              {t('frozen.title')}
            </p>
            <p
              className="italic opacity-90"
              style={{
                fontSize: 'clamp(13px, 2.6vw, 15px)',
                color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-umber)',
              }}
            >
              {frozenState.frozen_reason
                ? <>{t('frozen.reason_prefix')} {frozenState.frozen_reason}</>
                : <>{t('frozen.no_reason')}</>}
            </p>
            {whoami?.role === 'parent' && (
              <a
                href="/kill-switch"
                className="mt-2 italic underline underline-offset-4 decoration-1"
                style={{
                  fontSize: '14px',
                  color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
                }}
              >
                {t('frozen.open_kill_switch')}
              </a>
            )}
          </div>
        </div>
      ) : (
      <>
      {/* Mobile mini-composer: ✎ tap to write. Виден когда composer свёрнут. */}
      <button
        type="button"
        onClick={() => setMobilePanelsExpanded(true)}
        className={clsx(
          'md:hidden shrink-0 w-full text-left italic border-t px-4 py-2.5',
          mobilePanelsExpanded && 'hidden',
        )}
        style={{
          fontSize: '14px',
          fontFamily: 'inherit',
          borderColor: isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)',
          backgroundColor: isDark ? 'var(--color-umber-soft)' : 'var(--color-parchment-soft)',
          color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber)',
          opacity: 0.7,
        }}
        aria-label={t('cabinets.tap_to_write')}
      >
        ✎ {t('cabinets.tap_to_write')}
      </button>
      {/* 29.09.2026: поле ввода — одна карточка по центру колонки, как у больших
          окон: вложения сверху, текст, внизу скрепка и «отправить»/«стоп». */}
      <div
        className={clsx(
          'shrink-0 pt-2 pb-3 sm:pb-4 transition-colors duration-700 ease-in-out md:block',
          mobilePanelsExpanded ? 'block' : 'hidden',
        )}
      >
        <div className="w-full max-w-[860px] mx-auto px-3 sm:px-6">
          <div
            className="adam-composer"
            style={{
              ['--composer-bg' as string]: isDark ? 'var(--color-umber-soft)' : 'var(--color-parchment-soft)',
              ['--composer-border' as string]: isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)',
              ['--composer-focus' as string]: isDark ? 'var(--color-house-gold-soft)' : 'var(--color-terracotta)',
            }}
          >
            {/* F.11 / 2026-06-16: pending attachments preview (до 5 chip'ов). */}
            {pendingFiles.length > 0 && (
              <div
                className="px-3 pt-3 flex items-center gap-2 flex-wrap"
                role="region"
                aria-live="polite"
                aria-label={t('attachment.attached_label')}
              >
                <span className="italic shrink-0" style={{ fontSize: '12px',
                  color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-text-muted-day)' }}>
                  {pendingFiles.length}/{MAX_ATTACHMENTS}
                </span>
                {pendingFiles.map((f) => (
                  <span
                    key={f.id}
                    className="italic rounded-lg border inline-flex items-center gap-1.5"
                    style={{
                      fontSize: '12px',
                      padding: '3px 6px 3px 8px',
                      maxWidth: '220px',
                      borderColor: isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)',
                      backgroundColor: isDark ? 'rgba(168,140,95,0.12)' : 'rgba(168,140,95,0.10)',
                    }}
                    title={f.original_name}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.is_image ? '🖼' : '📎'} {f.original_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePendingFile(f.id)}
                      aria-label={t('attachment.remove')}
                      title={t('attachment.remove')}
                      style={{
                        background: 'transparent', border: 'none', cursor: 'pointer',
                        padding: '0 2px', lineHeight: 1,
                        fontSize: '14px',
                        color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => { setInput(e.target.value); adjustTextareaHeight() }}
              onKeyDown={handleKeyDown}
              placeholder={t('chat.input_placeholder')}
              disabled={isHydrating}
              className={clsx(
                'block w-full resize-none disabled:opacity-60',
                isDark ? 'dom-input-dark' : 'dom-input',
              )}
              style={{
                minHeight: 'clamp(56px, 10vw, 76px)',
                // F.36: ограничиваем высоту и включаем прокрутку, чтобы длинные
                // вопросы не растягивали textarea на весь экран.
                maxHeight: 'clamp(180px, 35vh, 340px)',
                overflowY: 'auto',
                padding: '14px 18px 4px',
                fontSize: 'clamp(15px, 3vw, 17px)',
                lineHeight: '1.6',
                fontFamily: 'inherit',
                color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber)',
              }}
            />
            <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-1">
              {filesCfg?.enabled && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || isLoading || isHydrating || pendingFiles.length >= MAX_ATTACHMENTS}
                  className="adam-act shrink-0 disabled:opacity-50"
                  style={{
                    width: 38, height: 38, borderRadius: 999,
                    ['--md-muted' as string]: isDark ? 'var(--color-ochre-soft)' : 'var(--color-ochre-dark)',
                    ['--md-ink' as string]: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber-deep)',
                    ['--md-hover' as string]: isDark ? 'rgba(168,140,95,0.16)' : 'rgba(168,140,95,0.14)',
                  }}
                  aria-label={t('attachment.pick_file')}
                  title={t('attachment.pick_file')}
                >
                  {/* 2026-06-16: скрепка вместо «+» по просьбе Творца, унификация со Столом и кабинетами. */}
                  {uploading ? <span className="italic" style={{ fontSize: '12px' }}>…</span> : <PaperclipIcon />}
                </button>
              )}
              <span className="flex-1" />
              {isLoading || isStreaming ? (
                <button
                  type="button"
                  onClick={handleCancelStream}
                  aria-label={t('chat.stop')}
                  title={t('chat.stop')}
                  className="shrink-0 inline-flex items-center justify-center rounded-full border cta-tap"
                  style={{
                    width: 40, height: 40,
                    backgroundColor: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber-deep)',
                    color: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)',
                    borderColor: 'transparent',
                  }}
                >
                  <StopIcon />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={(!input.trim() && pendingFiles.length === 0) || isHydrating}
                  aria-label={t('common.send')}
                  title={t('common.send')}
                  className={clsx(
                    'shrink-0 italic rounded-full border transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-45 inline-flex items-center justify-center gap-2 cta-tap',
                    isDark ? 'btn-send-night' : 'btn-send-day',
                  )}
                  style={{
                    height: 40,
                    minWidth: 40,
                    padding: '0 14px',
                    fontSize: '15px',
                    letterSpacing: '0.03em',
                    fontFamily: 'inherit',
                    backgroundColor: isDark ? 'var(--color-terracotta-light)' : 'var(--color-terracotta)',
                    color: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)',
                    borderColor: isDark ? 'var(--color-terracotta)' : 'var(--color-terracotta-dark)',
                  }}
                >
                  <SendIcon />
                  {/* Текст «Отправить» — только на sm+ */}
                  <span className="hidden sm:inline">{t('common.send')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      </>
      )}

      {/* Подвал */}
      <footer
        className="shrink-0 px-4 sm:px-10 pb-2 pt-0.5 flex items-center justify-between italic transition-colors duration-700 ease-in-out"
        style={{
          fontSize: '12px',
          opacity: 0.85,
          color: isDark ? 'var(--color-ochre-soft)' : 'var(--color-text-muted-day)',
        }}
      >
        <span>{currentDate}</span>
        <span>{t('common.house_footer')}</span>
      </footer>
      </div>
    </div>
  )
}
