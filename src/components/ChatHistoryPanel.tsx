// История чатов — панель сбоку. Открытая беседа — только чтение, в чат она не
// вмешивается: пишет Адам всегда в текущую.
import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { adamListConversations, type ConversationBrief } from '../api/adam'
import { Icon } from '../dom/icons'
import { Empty, Failed, Wait } from '../dom/kit'
import { useLoad } from '../dom/useLoad'
import { useModalShell } from '../hooks/useModalShell'

interface Props {
  currentId: string | null
  onOpen: (id: string, active: boolean) => void
  onClose: () => void
}

const GROUPS = ['today', 'yesterday', 'week', 'month', 'older'] as const
type Group = (typeof GROUPS)[number]

/** По календарным суткам, а не «24 часа назад»: вчера в 23:00 — это вчера. */
function groupOf(iso: string): Group {
  const midnight = (d: Date): number => new Date(d).setHours(0, 0, 0, 0)
  const days = Math.round((midnight(new Date()) - midnight(new Date(iso))) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days <= 7) return 'week'
  return days <= 30 ? 'month' : 'older'
}

export function ChatHistoryPanel({ currentId, onOpen, onClose }: Props): React.ReactElement {
  const { t, i18n } = useTranslation()
  const { data, error, loading, reload } = useLoad(adamListConversations)
  const ref = useModalShell(true, onClose)

  const groups = useMemo(() => {
    const m = new Map<Group, ConversationBrief[]>()
    for (const c of data ?? []) {
      const g = groupOf(c.last_message_at)
      m.set(g, [...(m.get(g) ?? []), c])
    }
    return GROUPS.flatMap((g) => (m.has(g) ? [{ key: g, rows: m.get(g)! }] : []))
  }, [data])

  const when = (iso: string, g: Group): string => new Date(iso).toLocaleString(i18n.language, {
    ...(g === 'today' || g === 'yesterday' ? {} : { day: 'numeric', month: 'long' }),
    ...(g === 'older' ? { year: 'numeric' } : { hour: '2-digit', minute: '2-digit' }),
  })

  return (
    <div className="veil veil--end" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section ref={ref} className="panel panel--side" role="dialog" aria-modal="true" aria-label={t('history.title')} tabIndex={-1}>
        <header className="panel-head">
          <h2>{t('history.title')}</h2>
          <button type="button" className="ico" onClick={onClose} aria-label={t('history.close_aria')}><Icon name="close" /></button>
        </header>
        <div className="panel-body" style={{ flex: 1 }} aria-busy={loading}>
          <p className="muted">{t('history.footer')}</p>
          {loading && !data && <Wait text={t('history.loading')} />}
          {!!error && <Failed title={t('history.failed')} error={error} onRetry={reload} />}
          {!error && data?.length === 0 && <Empty title={t('history.empty')} />}
          {groups.map((g) => (
            <section key={g.key}>
              <h3 className="side-h" style={{ padding: 0 }}>{t(`history.group_${g.key}`)}</h3>
              <ul className="rows">
                {g.rows.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button" className="row" style={{ flexWrap: 'wrap' }} onClick={() => onOpen(c.id, c.is_active)}
                      aria-current={c.id === currentId ? 'true' : undefined}
                    >
                      <span className="row-t" style={{ flexBasis: '100%', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {c.preview}
                      </span>
                      <span className="row-m num">
                        {[
                          when(c.last_message_at, g.key),
                          t('history.msg_count', { count: c.message_count }),
                          c.is_active && t('history.current'),
                          c.has_summary && t('history.in_memory'),
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  )
}
