// Насколько заполнено окно диалога (13.09.2026, слово Творца). После 75 %
// живая история начинает вытесняться в сводку — полоса становится тёмно-красной на 90.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ContextBudget } from '../api/adam'
import { Dots } from '../dom/kit'

export function ContextMeter({ budget, failed, onRetry }: {
  budget: ContextBudget | null
  failed: boolean
  onRetry: () => void
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const n = (v: number): string => v.toLocaleString(i18n.language)

  if (failed) return <button type="button" className="side-item muted" onClick={onRetry}><span>{t('context.failed')}</span></button>
  if (!budget) return <p className="side-item muted"><Dots /><span>{t('context.measuring')}</span></p>

  const p = Math.round(budget.percent)
  return (
    <div>
      <button type="button" className="side-item" aria-expanded={open} onClick={() => setOpen((v) => !v)} aria-label={t('context.aria', { percent: p })} style={{ flexWrap: 'wrap', rowGap: '0.35rem', paddingBlock: '0.5rem' }}>
        <span>{t('context.title')}</span>
        <b className="num" style={{ fontWeight: 400 }}>{p} %</b>
        <i className="meter" data-hot={p >= 90 ? '1' : undefined} style={{ flexBasis: '100%', display: 'block' }}><i style={{ width: `${Math.min(p, 100)}%` }} /></i>
      </button>
      {open && (
        <div className="meter-rows muted num" style={{ maxHeight: '14rem', overflowY: 'auto' }}>
          {budget.parts.filter((x) => x.tokens > 0).map((x) => (
            <p key={x.key}><span>{t(`context.parts_${x.key}`, { defaultValue: x.label })}</span><span>{n(x.tokens)}</span></p>
          ))}
          <p style={{ color: 'var(--ink)' }}><span>{t('context.total_of', { limit: n(budget.limit) })}</span><span>{n(budget.total)}</span></p>
          <p style={{ display: 'block' }}>
            {t('context.detail', {
              summary: n(budget.messages_in_summary), live: n(budget.messages_after_summary),
              by: t(`context.by_${budget.counted_by}`, { defaultValue: budget.counted_by }),
            })}
          </p>
        </div>
      )}
    </div>
  )
}
