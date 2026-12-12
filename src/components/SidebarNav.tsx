// Левая колонка Дома — одна на все внутренние страницы.
// 13.09.2026, слово Творца: управление живёт слева, а не строкой значков сверху.
// 11.12.2026: колонка общая (раньше была только у чата, с остальных страниц вела
// одна ссылка «к Адаму»), разделы по смыслу, редкое свёрнуто.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon, type IconName } from '../dom/icons'

export interface SideEntry {
  key: string
  label: string
  icon: IconName
  href?: string
  onClick?: () => void
  on?: boolean
  badge?: number
  disabled?: boolean
  note?: string
}

export interface SideGroup {
  key: string
  title?: string
  /** Группа сворачивается. */
  fold?: boolean
  items: SideEntry[]
}

interface Props {
  groups: SideGroup[]
  primary: SideEntry
  narrow?: boolean
  onNarrow?: () => void
  drawer?: boolean
  /** Любой щелчок по пункту: ящик на телефоне закрывается. */
  onPick?: () => void
  foot?: React.ReactNode
}

/** Подпись значка в свёрнутой колонке: и мыши, и клавиатуре. */
function useTip(active: boolean): [React.ReactNode, (label: string) => Record<string, unknown>] {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const bind = (label: string): Record<string, unknown> => {
    if (!active) return {}
    const show = (e: React.SyntheticEvent): void => {
      const r = e.currentTarget.getBoundingClientRect()
      const rtl = document.documentElement.dir === 'rtl'
      setTip({ text: label, x: rtl ? window.innerWidth - r.left + 10 : r.right + 10, y: r.top + r.height / 2 })
    }
    const hide = (): void => setTip(null)
    return { onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, 'aria-label': label }
  }
  return [tip && <span className="side-tip" role="presentation" style={{ insetInlineStart: tip.x, top: tip.y }}>{tip.text}</span>, bind]
}

export function SidebarNav({ groups, primary, narrow, onNarrow, drawer, onPick, foot }: Props): React.ReactElement {
  const { t } = useTranslation()
  const [tip, bind] = useTip(!!narrow)

  const entry = (i: SideEntry, className = 'side-item'): React.ReactElement => {
    const body = (
      <>
        <Icon name={i.icon} />
        {!narrow && <span>{i.label}{i.note && <small className="muted" style={{ display: 'block', fontSize: '1rem' }}>{i.note}</small>}</span>}
        {!!i.badge && <b className="side-badge">{i.badge}</b>}
      </>
    )
    const common = { className, 'data-on': i.on ? '1' : undefined, ...bind(i.label) }
    return i.href
      ? <a key={i.key} href={i.href} aria-current={i.on ? 'page' : undefined} onClick={onPick} {...common}>{body}</a>
      : (
        <button key={i.key} type="button" disabled={i.disabled} aria-pressed={i.on} onClick={() => { onPick?.(); i.onClick?.() }} {...common}>
          {body}
        </button>
      )
  }

  return (
    <div className={drawer ? 'side side--drawer' : 'side'} data-narrow={narrow ? '1' : undefined}>
      <div className="side-top">
        {!narrow && (
          <a className="brand-home" href="https://groznov.net" onClick={onPick}>
            <img src="/img/crest-160.webp" width={34} height={35} alt="" />
            {t('ui.house')}
          </a>
        )}
        {drawer
          ? <button type="button" className="ico" onClick={onPick} aria-label={t('sidebar.close')}><Icon name="close" /></button>
          : (
            <button
              type="button" className="ico" onClick={onNarrow} aria-expanded={!narrow}
              {...bind(t('sidebar.expand'))} aria-label={t(narrow ? 'sidebar.expand' : 'sidebar.collapse')}
            >
              <Icon name="menu" />
            </button>
          )}
      </div>
      <nav className="side-scroll" aria-label={t('sidebar.menu_aria')}>
        {entry(primary, 'btn btn--small side-cta')}
        {groups.map((g) => (
          <div key={g.key}>
            {g.fold && !narrow ? (
              <details>
                <summary className="side-item"><span>{g.title}</span></summary>
                <div className="side-sub">{g.items.map((i) => entry(i))}</div>
              </details>
            ) : (
              <>
                {g.title && !narrow && <p className="side-h">{g.title}</p>}
                {g.items.map((i) => entry(i))}
              </>
            )}
          </div>
        ))}
      </nav>
      {foot && !narrow && <div className="side-foot">{foot}</div>}
      {tip}
    </div>
  )
}
