// Набор Дома: страница, окно, поле, выбор, три исхода загрузки. Стили — dom.css.
import React, { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { errorText, isPaywall } from '../api/http'
import { useModalShell } from '../hooks/useModalShell'
import { copyText } from '../lib/clipboard'
import { PUBLIC_LANGS, publicHref, type PublicLang } from '../public/paths'
import { Icon, type IconName } from './icons'
import './dom.css'

export function Dots(): React.ReactElement {
  return <span className="dots" aria-hidden="true"><i /><i /><i /></span>
}

export function Wait({ text }: { text?: string }): React.ReactElement {
  const { t } = useTranslation()
  return <p className="wait" role="status"><Dots />{text ?? t('ui.loading')}</p>
}

export function Page({ title, lead, back, narrow, children }: {
  title: string
  lead?: React.ReactNode
  back?: { href: string; label: string }
  narrow?: boolean
  children: React.ReactNode
}): React.ReactElement {
  const { t } = useTranslation()
  useEffect(() => { document.title = `${title} — ${t('header.title')}` }, [title, t])
  return (
    <main id="main" tabIndex={-1} className={narrow ? 'page page--narrow' : 'page'} style={{ outline: 'none' }}>
      <header className="page-head">
        {back && <a className="page-back link" href={back.href}>{back.label}</a>}
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </header>
      {children}
    </main>
  )
}

/** «Пусто»: посмотрели, там честно ничего нет. */
export function Empty({ title, text, children, mid }: {
  title: string; text?: React.ReactNode; children?: React.ReactNode; mid?: boolean
}): React.ReactElement {
  return (
    <div className={mid ? 'hush hush--mid' : 'hush'}>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children}
    </div>
  )
}

/** «Не смог посмотреть»: причина человеческими словами и «ещё раз». */
export function Failed({ error, onRetry, title }: {
  error: unknown; onRetry?: () => void; title?: string
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  if (isPaywall(error)) return <Paywall error={error} />
  return (
    <div className="warn" role="alert">
      {title && <p><strong>{title}</strong></p>}
      <p>{errorText(error, t, i18n.language)}</p>
      {onRetry && <button type="button" className="act" onClick={onRetry}>{t('ui.retry')}</button>}
    </div>
  )
}

/** Бесплатные ответы закончились: слово и дорога к ценам на своём языке. */
export function Paywall({ error }: { error: unknown }): React.ReactElement {
  const { t, i18n } = useTranslation()
  const l = i18n.language.slice(0, 2)
  const lang = (PUBLIC_LANGS as readonly string[]).includes(l) ? l as PublicLang : 'en'
  return (
    <div className="note" role="alert">
      <h3>{t('ui.paywall_title')}</h3>
      <p>{errorText(error, t, i18n.language)}</p>
      <p className="form-end" style={{ marginTop: '0.8rem' }}>
        <a className="btn btn--small" href={publicHref(lang, 'pricing')}>{t('ui.paywall_cta')}</a>
        <a className="act" href="/cabinets">{t('headerActions.cabinets')}</a>
      </p>
    </div>
  )
}

export function FamilyOnly(): React.ReactElement {
  const { t } = useTranslation()
  return (
    <Empty title={t('ui.family_only_title')} text={t('ui.family_only_body')}>
      <a className="btn" href="/chat">{t('ui.to_talk')}</a>
    </Empty>
  )
}

export function Field({ label, hint, children }: {
  label: string; hint?: string; children: React.ReactNode
}): React.ReactElement {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <span className="muted">{hint}</span>}
    </label>
  )
}

export function Choice<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (v: T) => void
}): React.ReactElement {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="chip upper" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Окно поверх страницы. Фокус внутри, Escape закрывает, прокрутка под ним заперта. */
export function Modal({ title, onClose, children, wide, keep }: {
  title: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
  /** Не закрывать щелчком мимо: внутри набранный текст или реквизиты оплаты. */
  keep?: boolean
}): React.ReactElement {
  const { t } = useTranslation()
  const id = useId()
  const ref = useModalShell(true, onClose)
  return createPortal(
    <div className="veil veil--mid" onMouseDown={(e) => { if (!keep && e.target === e.currentTarget) onClose() }}>
      <section
        ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        className={wide ? 'panel panel--wide' : 'panel'}
      >
        <header className="panel-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="ico" onClick={onClose} aria-label={t('common.close')}><Icon name="close" /></button>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </div>,
    document.body,
  )
}

/** Вопрос перед необратимым — вместо окна браузера. */
export function Ask({ title, text, yes, input, onYes, onClose }: {
  title: string
  text?: string
  yes: string
  /** Подпись поля, если нужен ещё и ответ словами. */
  input?: string
  onYes: (value: string) => void
  onClose: () => void
}): React.ReactElement {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  return (
    <Modal title={title} onClose={onClose}>
      {text && <p>{text}</p>}
      {input && (
        <Field label={input}>
          <textarea className="inp" rows={3} data-first value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      )}
      <div className="panel-end">
        <button type="button" className="btn btn--quiet btn--small" onClick={onClose}>{t('ui.cancel')}</button>
        <button type="button" className="btn btn--small" data-first={input ? undefined : ''} onClick={() => { onYes(value.trim()); onClose() }}>{yes}</button>
      </div>
    </Modal>
  )
}

/** «Копировать» с честной галочкой: она появляется, только если буфер принял. */
export function CopyTool({ text, label, withText, icon = 'copy' }: {
  text: string; label: string; withText?: boolean; icon?: IconName
}): React.ReactElement {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => setDone(false), 1600)
    return () => window.clearTimeout(id)
  }, [done])
  return (
    <button
      type="button" className="tool" title={done ? t('chat.copied') : label}
      aria-label={done ? t('chat.copied') : label}
      onClick={() => { void copyText(text).then(setDone) }}
    >
      <Icon name={done ? 'check' : icon} size={18} />
      {withText && <span>{done ? t('chat.copied') : t('chat.copy')}</span>}
    </button>
  )
}
