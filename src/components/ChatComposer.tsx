// Поле ввода — одно для чата, Стола и кабинета. Растёт вместе с текстом,
// принимает файлы скрепкой, перетаскиванием и из буфера.
// Enter — новая строка, Ctrl/Cmd + Enter — отправить.
import React, { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Dots } from '../dom/kit'
import { Icon } from '../dom/icons'
import type { Attachments } from '../hooks/useAttachments'

interface Props {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  /** Есть — вместо «Отправить» стоит «Остановить». */
  onStop?: () => void
  /** Есть — рядом с «Отправить» стоит «Голос». */
  onVoice?: () => void
  files: Attachments
  placeholder: string
  /** Отправка сейчас невозможна, но писать можно. */
  hold?: boolean
  disabled?: boolean
  note?: string
}

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

export function ChatComposer({
  value, onChange, onSend, onStop, onVoice, files, placeholder, hold, disabled, note,
}: Props): React.ReactElement {
  const { t } = useTranslation()
  const area = useRef<HTMLTextAreaElement | null>(null)

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  const ready = !disabled && !hold && !onStop && !files.uploading && (value.trim().length > 0 || files.items.length > 0)

  return (
    <form className="comp-box" onSubmit={(e) => { e.preventDefault(); if (ready) onSend() }}>
      <div className="comp">
        {files.items.length > 0 && (
          <div className="files" role="group" aria-label={t('attachment.attached_label')}>
            {files.items.map((f) => (
              <span key={f.id} className="file" title={f.original_name}>
                <Icon name={f.is_image ? 'image' : 'clip'} size={18} />
                <span>{f.original_name}</span>
                <button type="button" className="ico" onClick={() => files.remove(f.id)} aria-label={`${t('attachment.remove')}: ${f.original_name}`}>
                  <Icon name="close" size={16} />
                </button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={area} rows={1} value={value} disabled={disabled} enterKeyHint="enter"
          placeholder={placeholder} aria-label={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (ready) onSend() }
          }}
          onPaste={(e) => {
            if (files.enabled && e.clipboardData.files.length > 0) { e.preventDefault(); void files.add(e.clipboardData.files) }
          }}
        />
        <div className="comp-row">
          {files.enabled && (
            <button
              type="button" className="ico" onClick={files.pick}
              disabled={disabled || files.uploading || files.full}
              aria-label={t('attachment.pick_file')} title={t('attachment.pick_file')}
            >
              <Icon name="clip" />
            </button>
          )}
          {files.uploading
            ? <span className="comp-hint" role="status"><Dots /> {t('attachment.loading')}</span>
            : <span role="status" className={note ? 'comp-hint' : 'comp-hint comp-hint--keys'}>{note ?? t('ui.send_hint', { key: MAC ? '⌘' : 'Ctrl' })}</span>}
          {onVoice && !onStop && (
            <button type="button" className="btn btn--quiet" onClick={onVoice} disabled={disabled} title={t('headerActions.voice')}>
              <Icon name="voice" size={18} />{t('cabinets.voice_btn')}
            </button>
          )}
          {onStop ? (
            <button type="button" className="btn btn--quiet" onClick={onStop}>
              <Icon name="stop" size={18} />{t('chat.stop')}
            </button>
          ) : (
            <button type="submit" className="btn" disabled={!ready}>
              {t('common.send')}<Icon name="send" size={18} />
            </button>
          )}
        </div>
      </div>
    </form>
  )
}
