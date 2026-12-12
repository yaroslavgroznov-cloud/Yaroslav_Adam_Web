// Поручения Адаму: он выполняет в своём ритме и кладёт результат сюда.
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { taskCancel, taskCreate, taskGet, tasksList, taskSeen, type AdamTask, type TaskStatus } from '../api/tasks'
import { ApiError, errorText } from '../api/http'
import { Empty, Failed, FamilyOnly, Field, Page, Wait } from '../dom/kit'
import { toast } from '../dom/toast'
import { useLoad } from '../dom/useLoad'
import { AdamMarkdown } from './AdamMarkdown'

const TONE: Record<TaskStatus, string> = {
  pending: 'wait', running: 'wait', awaiting_payment: 'wait', done: 'ok', failed: 'bad', cancelled: 'off',
}

export function TasksPanel(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const { data, error, loading, reload, set } = useLoad(() => tasksList())
  const [openId, setOpenId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const replace = (next: AdamTask): void => set((prev) => prev.map((x) => (x.id === next.id ? next : x)))

  // Пока Адам работает, список обновляется сам.
  const active = data?.some((x) => x.status === 'pending' || x.status === 'running')
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => { if (!document.hidden) reload() }, 5000)
    return () => window.clearInterval(id)
  }, [active, reload])

  async function create(): Promise<void> {
    setBusy(true)
    setFailure(null)
    try {
      const made = await taskCreate(title.trim(), text.trim())
      set((prev) => [made, ...prev])
      setTitle('')
      setText('')
      toast(t('tasks.created'))
    } catch (e) {
      console.error('[tasks] поручение не создано:', e)
      setFailure(e)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(task: AdamTask): Promise<void> {
    if (openId === task.id) { setOpenId(null); return }
    setOpenId(task.id)
    try {
      const fresh = await taskGet(task.id)
      replace(fresh)
      if (fresh.status === 'done' && !fresh.seen_at) replace(await taskSeen(task.id))
    } catch (e) {
      console.error('[tasks] подробности не обновились, показано прежнее:', e)
    }
  }

  const cancel = (id: number): void => {
    taskCancel(id).then(replace, (e: unknown) => toast(errorText(e, t, i18n.language)))
  }

  if (error instanceof ApiError && error.status === 403) {
    return <Page title={t('tasks.title')} narrow><FamilyOnly /></Page>
  }
  return (
    <Page title={t('tasks.title')} lead={t('tasks.intro')} narrow>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void create() }}>
        <Field label={t('tasks.title_placeholder')}>
          <input className="inp" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
        </Field>
        <Field label={t('tasks.instructions_placeholder')}>
          <textarea className="inp" rows={4} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
        </Field>
        {!!failure && <Failed title={t('tasks.create_failed')} error={failure} />}
        <div className="form-end">
          <button type="submit" className="btn" disabled={busy || !title.trim() || !text.trim()}>{busy ? t('ui.sending') : t('tasks.send_btn')}</button>
        </div>
      </form>

      <section className="sect">
        <h2>{t('tasks.list_title')}</h2>
        {loading && !data && <Wait />}
        {!!error && <Failed title={t('tasks.load_failed')} error={error} onRetry={reload} />}
        {!error && data?.length === 0 && <Empty title={t('tasks.empty')} />}
        {!!data?.length && (
          <ul className="rows">
            {data.map((x) => (
              <li key={x.id}>
                <button type="button" className="row" aria-expanded={openId === x.id} onClick={() => void toggle(x)}>
                  <span className="row-t">{x.title}</span>
                  <span className="row-m state" data-s={TONE[x.status]}>{t(x.status === 'awaiting_payment' ? 'ui.task_awaits_payment' : `tasks.status_${x.status}`)}</span>
                  <span className="row-m num">{new Date(x.created_at).toLocaleString(i18n.language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                </button>
                {openId === x.id && (
                  <div className="row-open">
                    <div>
                      <p className="muted">{t('tasks.instructions_label')}</p>
                      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.instructions}</p>
                    </div>
                    {x.status === 'done' && x.result && (
                      <div>
                        <p className="muted">{t('tasks.result_label')}</p>
                        <AdamMarkdown text={x.result} />
                        {x.r2_download_url && <a className="act" href={x.r2_download_url} target="_blank" rel="noopener noreferrer">{t('tasks.download_full')}</a>}
                        <p className="muted">{t('tasks.delivery_status', { email: x.email_delivered ? '✓' : '—', messenger: x.messenger_delivered ? '✓' : '—' })}</p>
                      </div>
                    )}
                    {x.status === 'failed' && <p className="warn">{x.error || t('tasks.failed_generic')}</p>}
                    {x.status === 'pending' && <button type="button" className="act" onClick={() => cancel(x.id)}>{t('tasks.cancel_btn')}</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  )
}
