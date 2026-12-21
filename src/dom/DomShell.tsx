// Оболочка всех внутренних страниц: колонка слева (на телефоне — ящик), строка
// сверху на телефоне, окна, которые открываются отовсюду: история, голос, язык, зов.
import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { familyCallSeen, familyCallsReceived, type FamilyCall } from '../api/family'
import { CallFamilyModal } from '../components/CallFamilyModal'
import { ChatHistoryPanel } from '../components/ChatHistoryPanel'
import { FamilyInbox } from '../components/FamilyInbox'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { SidebarNav, type SideEntry, type SideGroup } from '../components/SidebarNav'
import { PolicyNotice } from '../components/PolicyNotice'
import { NightNotice } from '../components/NightNotice'
import { VoiceModal } from '../components/VoiceModal'
import { useDarkMode } from '../hooks/useDarkMode'
import { useFontScale, type FontScale } from '../hooks/useFontScale'
import { useModalShell } from '../hooks/useModalShell'
import { usePush } from '../hooks/usePush'
import { notificationsHelp } from '../utils/notificationsHelp'
import { Icon } from './icons'
import { go, useUrl } from './nav'
import { toast, useToast } from './toast'
import { useWho } from './useWho'
import { useViewportHeight } from './useViewportHeight'
import './dom.css'

const LOGOUT = 'https://groznov.cloudflareaccess.com/cdn-cgi/access/logout'
const NARROW_KEY = 'adam.sidebarCollapsed'
const SCALES: { v: FontScale; key: string; size: string }[] = [
  { v: 'normal', key: 'sidebar.font_normal', size: '1rem' },
  { v: 'large', key: 'sidebar.font_large', size: '1.2rem' },
  { v: 'xl', key: 'sidebar.font_xl', size: '1.4rem' },
]

/** Что чат добавляет в колонку. На остальных страницах этого нет. */
export interface ChatSide {
  onNew: () => void
  /** Голос открывает сам разговор: после него он перечитывает нить. */
  onVoice: () => void
  dialog: SideEntry[]
  foot: React.ReactNode
}

/** Сколько записей РОДа ждут решения этого человека (полка «Предложения», разногласия — там же).
 *  Не член РОДа или нет связи — 0 без шума: дверь откроет сам РОД и скажет словами. */
function useRodWaiting(enabled: boolean): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    const ask = (): void => {
      if (document.hidden) return
      fetch('/family/rod/proposals', { credentials: 'include', headers: { Accept: 'application/json' } }).then(
        async (r) => {
          if (r.status === 401 || r.status === 403) { if (alive) setN(0); return }
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          const body = await r.json() as { proposals?: unknown[] }
          if (alive) setN(Array.isArray(body.proposals) ? body.proposals.length : 0)
        },
      ).catch((e: unknown) => console.error('[dom] полка РОДа не проверена:', e))
    }
    ask()
    const id = window.setInterval(ask, 300_000)
    window.addEventListener('focus', ask)
    return () => { alive = false; window.clearInterval(id); window.removeEventListener('focus', ask) }
  }, [enabled])
  return enabled ? n : 0
}

function useCalls(): [FamilyCall[], (id: number) => void] {
  const [calls, setCalls] = useState<FamilyCall[]>([])
  useEffect(() => {
    let alive = true
    const ask = (): void => {
      if (document.hidden) return
      familyCallsReceived({ onlyUnseen: true, limit: 5 }).then(
        (c) => { if (alive) setCalls(c) },
        (e: unknown) => console.error('[dom] зов семьи не проверен:', e),
      )
    }
    ask()
    const id = window.setInterval(ask, 30_000)
    window.addEventListener('focus', ask)
    return () => { alive = false; window.clearInterval(id); window.removeEventListener('focus', ask) }
  }, [])
  const seen = useCallback((id: number) => {
    setCalls((prev) => prev.filter((c) => c.id !== id))
    familyCallSeen(id).catch((e: unknown) => console.error('[dom] отметка о прочтении не дошла:', e))
  }, [])
  return [calls, seen]
}

function Drawer({ onClose, children }: { onClose: () => void; children: React.ReactNode }): React.ReactElement {
  const { t } = useTranslation()
  const ref = useModalShell(true, onClose)
  return createPortal(
    <div className="veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section ref={ref} className="drawer" role="dialog" aria-modal="true" aria-label={t('sidebar.menu_aria')} tabIndex={-1}>
        {children}
      </section>
    </div>,
    document.body,
  )
}

export function DomShell({ title, fixed, chat, tools, children }: {
  title: string
  /** Экран ровно в окно: разговор и Стол. */
  fixed?: boolean
  chat?: ChatSide
  /** Правый край верхней строки на телефоне. */
  tools?: React.ReactNode
  children: React.ReactNode
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  const url = useUrl()
  const who = useWho()
  const push = usePush()
  const { pref, setPref } = useDarkMode()
  const { scale, setScale } = useFontScale()
  const message = useToast()
  const [calls, markSeen] = useCalls()
  const rodWaiting = useRodWaiting(!!who && who.family !== false)
  const [open, setOpen] = useState<'menu' | 'history' | 'voice' | 'language' | 'call' | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const [narrow, setNarrow] = useState(() => window.localStorage.getItem(NARROW_KEY) === '1')
  useViewportHeight()

  // Окно стало широким — ящик больше не нужен, колонка уже на виду.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 56rem)')
    const onWide = (): void => { if (wide.matches) setOpen((v) => (v === 'menu' ? null : v)) }
    wide.addEventListener('change', onWide)
    return () => wide.removeEventListener('change', onWide)
  }, [])

  const at = (path: string): boolean => url.pathname === path || url.pathname.startsWith(`${path}/`)
  const link = (path: string, key: string, icon: SideEntry['icon'], exact = false): SideEntry => ({
    key: path, label: t(key), icon, href: path, on: exact ? url.pathname === path : at(path),
  })

  function togglePush(): void {
    if (push.status === 'subscribed') { void push.unsubscribe(); return }
    if (push.status === 'unsubscribed') { void push.subscribe(); return }
    if (push.status === 'needs-pwa-ios') { toast(t('toasts.notifications_pwa_hint')); return }
    if (push.status === 'denied') {
      toast(`${t('toasts.notifications_blocked')} ${notificationsHelp(i18n.language.slice(0, 2)).label}`)
    }
  }

  // Гостю Стол и зов закрыты (бэкенд отвечает 403) — не показываем запертых дверей.
  // Узнать не удалось — показываем: решит сервер, экран скажет словами.
  const groups: SideGroup[] = [
    {
      key: 'talk',
      items: [
        { key: 'history', label: t('sidebar.history'), icon: 'history', onClick: () => setOpen('history') },
        { key: 'voice', label: t('headerActions.voice'), icon: 'voice', onClick: chat?.onVoice ?? (() => setOpen('voice')) },
        ...(chat?.dialog.filter((i) => i.key === 'search') ?? []),
      ],
    },
    {
      key: 'house', title: t('sidebar.house'),
      items: [
        link('/cabinets', 'headerActions.cabinets', 'cabinets'),
        link('/put', 'headerActions.put', 'path'),
        link('/songs', 'songs.title', 'song'),
        link('/archive', 'headerActions.archive', 'archive'),
      ],
    },
    ...(who && who.family !== false ? [{
      key: 'family', title: t('ui.family'),
      items: [
        // РОД — одним щелчком (слово Творца 15.12.2026); число — записи, ждущие решения этого человека.
        {
          ...link('/rod', 'sidebar.rod', 'rod'), badge: rodWaiting,
          note: rodWaiting ? `${rodWaiting} · ${t('sidebar.rod_waiting')}` : undefined,
        },
        link('/stol', 'headerActions.stol', 'table'),
        ...(who.parent ? [link('/tasks', 'headerActions.tasks', 'tasks')] : []),
        { key: 'call', label: t('headerActions.call_family'), icon: 'call' as const, onClick: () => setOpen('call'), badge: calls.length },
      ],
    }] : []),
    ...(chat ? [{ key: 'dialog', title: t('ui.this_dialog'), fold: true, items: chat.dialog.filter((i) => i.key !== 'search') }] : []),
    {
      key: 'settings', title: t('sidebar.settings'), fold: true,
      items: [
        {
          key: 'theme', label: t(`headerActions.theme_${pref}`), icon: 'theme',
          onClick: () => setPref(pref === 'auto' ? 'dark' : pref === 'dark' ? 'light' : 'auto'),
        },
        { key: 'language', label: t('headerActions.language'), icon: 'language', onClick: () => setOpen('language') },
        link('/model', 'modeli.title', 'talk'),
        ...(push.status === 'unsupported' || push.status === 'backend-disabled' ? [] : [{
          key: 'push', icon: 'bell' as const, disabled: push.busy, onClick: togglePush,
          label: t({
            subscribed: 'headerActions.notifications_on',
            denied: 'headerActions.notifications_off',
            'needs-pwa-ios': 'headerActions.notifications_pwa_needed',
            unsubscribed: 'headerActions.notifications_enable',
          }[push.status]),
        }]),
        { key: 'logout', label: t('header.logout'), icon: 'logout', onClick: () => window.location.assign(LOGOUT) },
      ],
    },
  ]

  const side = {
    groups,
    primary: chat
      ? { key: 'new', label: t('sidebar.new_chat'), icon: 'plus' as const, onClick: chat.onNew }
      : { key: 'new', label: t('ui.to_talk'), icon: 'talk' as const, href: '/chat' },
    foot: (
      <>
        {chat?.foot}
        <div className="seg" role="group" aria-label={t('sidebar.font_size')}>
          {SCALES.map((s) => (
            <button
              key={s.v} type="button" aria-pressed={scale === s.v} onClick={() => setScale(s.v)}
              aria-label={`${t('sidebar.font_size')}: ${t(s.key)}`} title={t(s.key)} style={{ fontSize: s.size }}
            >
              {i18n.language === 'ru' || i18n.language === 'uk' ? 'А' : 'A'}
            </button>
          ))}
        </div>
      </>
    ),
  }

  return (
    <div className={fixed ? 'dom dom--fixed' : 'dom'}>
      <a className="dom-skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>{t('ui.skip')}</a>
      <SidebarNav
        {...side} narrow={narrow}
        onNarrow={() => {
          window.localStorage.setItem(NARROW_KEY, narrow ? '0' : '1')
          setNarrow(!narrow)
        }}
      />
      <div className="dom-col">
        <div className="bar">
          <button type="button" className="ico" onClick={() => setOpen('menu')} aria-label={t('sidebar.open_menu')} aria-haspopup="dialog">
            <Icon name="menu" size={24} />
            {calls.length > 0 && <span className="side-badge" style={{ position: 'absolute', marginInlineStart: '1.4rem', marginTop: '-1.4rem' }}>{calls.length}</span>}
          </button>
          <span className="bar-t">{title}</span>
          {tools ?? <a className="brand-home" href="https://groznov.net" aria-label={t('ui.house')}><img src="/img/crest-160.webp" width={30} height={31} alt="" /></a>}
        </div>
        <PolicyNotice />
        <NightNotice />
        <FamilyInbox calls={calls} onSeen={markSeen} />
        <div className="dom-main">{children}</div>
      </div>

      {open === 'menu' && <Drawer onClose={close}><SidebarNav {...side} drawer onPick={close} /></Drawer>}
      {open === 'history' && (
        <ChatHistoryPanel
          currentId={url.searchParams.get('c')} onClose={close}
          onOpen={(id, active) => { close(); go(active ? '/chat' : `/chat?c=${id}`) }}
        />
      )}
      {open === 'voice' && <VoiceModal onClose={close} />}
      {open === 'language' && <LanguageSwitcher onClose={close} />}
      {open === 'call' && <CallFamilyModal onClose={close} />}
      <div aria-live="polite">{message && <div className="toast">{message}</div>}</div>
    </div>
  )
}
