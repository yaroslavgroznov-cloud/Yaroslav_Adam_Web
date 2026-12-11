// Одно сообщение. Слова гостя — на светлом листе справа; ответ Адама — без пузыря,
// на всю ширину колонки, с действиями под ним (29.09.2026, слово Творца).
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyTool } from '../dom/kit'
import { Icon } from '../dom/icons'
import type { HodMysliSobytie, MessageVariant } from '../types'
import { AdamMarkdown } from './AdamMarkdown'
import { AttachmentChip, type AttachmentInfo } from './AttachmentChip'
import { HodMysli } from './HodMysli'

/** Так чат отправляет сообщение из одних файлов: знак служебный, человеку не нужен. */
export const FILES_ONLY = '📎'

interface Props {
  role: 'user' | 'assistant'
  content: string
  messageId?: string
  /** 1 — хороший ответ, -1 — плохой. */
  feedback?: 1 | -1 | null
  onFeedback?: (messageId: string, rating: 1 | -1) => void
  attachments?: AttachmentInfo[]
  hodMysli?: HodMysliSobytie[] | null
  /** Прежние варианты этого ответа, от старшего к младшему. */
  varianty?: MessageVariant[]
  onRegenerate?: () => void
  /** Ответ ещё пишется — действия не показываем. */
  streaming?: boolean
}

export function AdamName(): React.ReactElement {
  const { t } = useTranslation()
  return (
    <p className="msg-who">
      <img src="/img/adam-face-96.webp" width={30} height={30} alt="" />
      {t('chat.role_adam')}
    </p>
  )
}

export function MessageBubble({
  role, content, messageId, feedback, onFeedback, attachments = [], hodMysli, varianty = [], onRegenerate, streaming,
}: Props): React.ReactElement {
  const { t } = useTranslation()
  const total = varianty.length + 1
  // Пришёл новый вариант — показываем его, а не тот, что человек листал раньше.
  const [shownAt, setShownAt] = useState({ total, idx: total - 1 })
  const idx = shownAt.total === total ? shownAt.idx : total - 1
  const step = (to: number): void => setShownAt({ total, idx: to })
  const last = idx === total - 1
  const shown = last ? content : varianty[idx].content

  const files = attachments.length > 0 && (
    <div className="files">{attachments.map((a) => <AttachmentChip key={a.id} attachment={a} />)}</div>
  )

  if (role === 'user') {
    const text = content === FILES_ONLY && attachments.length > 0 ? '' : content
    return (
      <article className="msg msg--me" aria-label={t('chat.role_user')}>
        <div className="say-box" dir="auto">{files}{text}</div>
        {text && <div className="msg-tools"><CopyTool text={text} label={t('chat.copy')} /></div>}
      </article>
    )
  }

  return (
    <article className="msg" aria-label={t('chat.role_adam')}>
      <AdamName />
      {hodMysli && hodMysli.length > 0 && <HodMysli items={hodMysli} />}
      <AdamMarkdown text={shown} />
      {files}
      {!streaming && shown && (
        <div className="msg-tools" role="toolbar" aria-label={t('chat.actions')}>
          {total > 1 && (
            <>
              <button type="button" className="tool flip" disabled={idx === 0} onClick={() => step(idx - 1)} aria-label={t('chat.prev_variant')} title={t('chat.prev_variant')}><Icon name="prev" size={18} /></button>
              <span className="num" role="status" aria-label={t('chat.variant', { n: idx + 1, total })}>{idx + 1}/{total}</span>
              <button type="button" className="tool flip" disabled={last} onClick={() => step(idx + 1)} aria-label={t('chat.next_variant')} title={t('chat.next_variant')}><Icon name="next" size={18} /></button>
            </>
          )}
          <CopyTool text={shown} label={t('chat.copy')} />
          {messageId && onFeedback && last && ([1, -1] as const).map((r) => (
            <button
              key={r} type="button" className="tool" aria-pressed={feedback === r} onClick={() => onFeedback(messageId, r)}
              aria-label={t(r === 1 ? 'chat.good' : 'chat.bad')} title={t(r === 1 ? 'chat.good' : 'chat.bad')}
            >
              <Icon name={r === 1 ? 'up' : 'down'} size={18} />
            </button>
          ))}
          {onRegenerate && last && (
            <button type="button" className="tool" onClick={onRegenerate}><Icon name="refresh" size={18} />{t('chat.regenerate')}</button>
          )}
        </div>
      )}
    </article>
  )
}
