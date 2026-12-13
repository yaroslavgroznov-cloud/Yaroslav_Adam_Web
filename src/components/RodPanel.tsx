import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError, jsonOrError } from '../api/http'
import { Failed, Field, Page, Wait } from '../dom/kit'
import { useLoad } from '../dom/useLoad'
import { RodConnections, RodConfirmations } from './RodConnections'

interface RodIdentity { member: string; role: string; name: string; memory_authorized?: boolean }
interface RodMembers {
  members: { id: string; name: string; role: string }[]
  verified_accounts: { id: string; name: string; linked: string | null }[]
}

async function rodRequest<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/family/rod/${path}`, {
    credentials: 'include',
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  })
  return jsonOrError<T>(response)
}

interface Message { role: 'user' | 'assistant'; content: string }
interface Turn { status: string; reply?: string }

function MemoryConsent({ allowed, changed }: { allowed: boolean; changed: () => void }): React.ReactElement {
  const { t } = useTranslation()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  async function save(enabled: boolean): Promise<void> {
    if (enabled && !consent) return
    setBusy(true); setError(null)
    try { await rodRequest('memory-consent', { enabled }); changed(); setConsent(false) }
    catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <section className="sect">
    <h2>{t('rod.memory_access')}</h2><p>{t(allowed ? 'rod.memory_allowed' : 'rod.memory_closed')}</p>
    {!allowed && <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {t('rod.memory_personal_consent')}</label>}
    <div className="form-end"><button className="btn" type="button" disabled={busy || (!allowed && !consent)} onClick={() => void save(!allowed)}>{t(allowed ? 'rod.memory_revoke' : 'rod.memory_allow')}</button></div>
    {!!error && <Failed error={error} />}
  </section>
}

function FamilyNotes(): React.ReactElement {
  const { t } = useTranslation()
  const { data, loading, error } = useLoad(() => rodRequest<{ messages: Message[] }>('dialogue'))
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [shareText, setShareText] = useState('')
  const [consent, setConsent] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [shareStatus, setShareStatus] = useState('')
  const active = useRef(true)
  const shareRequest = useRef<string | null>(null)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  const shown = messages.length ? messages : data?.messages ?? []

  async function ask(): Promise<void> {
    if (busy || !question.trim()) return
    const text = question.trim()
    const history = [...shown, { role: 'user' as const, content: text }]
    setBusy(true)
    setFailure(null)
    setMessages(history)
    try {
      const requestId = crypto.randomUUID()
      let turn = await rodRequest<Turn>('ask', { question: text, request_id: requestId })
      const deadline = Date.now() + 10 * 60 * 1000
      while (turn.status === 'processing' && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 3000))
        if (!active.current) return
        turn = await rodRequest<Turn>(`ask/${requestId}`)
      }
      if (turn.status !== 'completed' || !turn.reply) throw new Error(t('rod.local_failed'))
      if (active.current) {
        setMessages([...history, { role: 'assistant', content: turn.reply }])
        setQuestion('')
      }
    } catch (e) {
      if (active.current) setFailure(e)
    } finally {
      if (active.current) setBusy(false)
    }
  }

  async function share(): Promise<void> {
    if (!consent || sharing || !shareText.trim()) return
    setSharing(true)
    setShareStatus('')
    setFailure(null)
    try {
      shareRequest.current ??= crypto.randomUUID()
      const result = await rodRequest<{ status: string }>('share', {
        text: shareText, request_id: shareRequest.current, consent: true,
      })
      setShareStatus(result.status === 'podtverzhdeno' ? t('rod.share_done')
        : result.status === 'gipoteza' ? t('rod.share_guardian') : t('rod.share_interrupted'))
      if (result.status === 'podtverzhdeno' || result.status === 'gipoteza') {
        setShareText('')
        setConsent(false)
        shareRequest.current = null
      }
    } catch (e) { setFailure(e) } finally { setSharing(false) }
  }

  return <section className="sect">
    <h2>{t('rod.local_title')}</h2>
    <p>{t('rod.local_note')}</p>
    {loading && <Wait />}
    {!!error && <Failed error={error} />}
    <div role="log" aria-live="polite">
      {shown.map((m, i) => <article key={i} className="sect" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        <strong>{m.role === 'user' ? t('rod.you') : t('rod.ai')}</strong>
        <p>{m.content}</p>
        {m.role === 'user' && <button className="act" type="button" onClick={() => { setShareText(m.content.slice(0, 1800)); setConsent(false); setShareStatus(''); shareRequest.current = null }}>{t('rod.share_select')}</button>}
      </article>)}
    </div>
    <form onSubmit={(e) => { e.preventDefault(); void ask() }}>
      <Field label={t('rod.question')}><textarea className="inp" rows={3} value={question} maxLength={4000} required disabled={busy} onChange={(e) => setQuestion(e.target.value)} /></Field>
      <button className="btn" disabled={busy || !question.trim()}>{busy ? t('rod.local_wait') : t('rod.ask')}</button>
    </form>
    {!!failure && <Failed error={failure} />}
    <h3>{t('rod.share_title')}</h3>
    <p>{t('rod.share_note')}</p>
    <form onSubmit={(e) => { e.preventDefault(); void share() }}>
      <Field label={t('rod.share_preview')}><textarea className="inp" rows={4} value={shareText} maxLength={1800} required onChange={(e) => { setShareText(e.target.value); setConsent(false); setShareStatus(''); shareRequest.current = null }} /></Field>
      <label className="field"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {t('rod.share_consent')}</label>
      <button className="btn" disabled={!consent || !shareText.trim() || sharing}>{t('rod.share_button')}</button>
      {shareStatus && <p role="status">{shareStatus}</p>}
    </form>
  </section>
}

function MemberLinks({ onChange }: { onChange: () => void }): React.ReactElement {
  const { t } = useTranslation()
  const { data, error, loading, reload } = useLoad(() => rodRequest<RodMembers>('members'))
  const [account, setAccount] = useState('')
  const [member, setMember] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [saved, setSaved] = useState(false)
  const [newRole, setNewRole] = useState('')
  const [guardian, setGuardian] = useState('')
  const selected = data?.verified_accounts.find((x) => x.id === account)

  async function save(next: string | null): Promise<void> {
    if (!selected || saving) return
    setSaving(true)
    setFailure(null)
    setSaved(false)
    try {
      await rodRequest('link', { user_id: selected.id, member: next })
      setSaved(true)
      reload()
      onChange()
    } catch (e) {
      setFailure(e)
    } finally {
      setSaving(false)
    }
  }

  async function enroll(): Promise<void> {
    if (!selected || selected.linked || !newRole || saving) return
    if ((newRole === 'rebenok' || newRole === 'podrostok') && !guardian) return
    setSaving(true); setFailure(null); setSaved(false)
    try {
      await rodRequest('enroll', { user_id: selected.id, role: newRole, guardians: guardian ? [guardian] : [] })
      setSaved(true); reload(); onChange()
    } catch (e) { setFailure(e) } finally { setSaving(false) }
  }

  return (
    <section className="sect">
      <h2>{t('rod.accounts')}</h2>
      <p>{t('rod.accounts_note')}</p>
      {loading && <Wait />}
      {!!error && <Failed error={error} onRetry={reload} />}
      {!error && data && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); if (member) void save(member) }}>
          <Field label={t('rod.account')}>
            <select className="inp" value={account} disabled={saving} required onChange={(e) => { setAccount(e.target.value); setMember(''); setSaved(false) }}>
              <option value="">{t('rod.choose_account')}</option>
              {data.verified_accounts.map((x) => <option key={x.id} value={x.id}>{x.name}{x.linked ? ` · ${t('rod.linked')}` : ''}</option>)}
            </select>
          </Field>
          <Field label={t('rod.member')}>
            <select className="inp" value={member} disabled={saving || !selected} required onChange={(e) => { setMember(e.target.value); setSaved(false) }}>
              <option value="">{t('rod.choose_member')}</option>
              {data.members.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
          <div className="form-end">
            <button className="btn" type="submit" disabled={saving || !selected || !member}>{t('rod.link')}</button>
            <button className="act" type="button" disabled={saving || !selected?.linked} onClick={() => void save(null)}>{t('rod.unlink')}</button>
          </div>
          <details><summary>{t('rod.enroll')}</summary>
            <Field label={t('rod.enroll_role')}><select className="inp" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
              <option value="">{t('rod.enroll_choose')}</option>
              <option value="vzroslyy">{t('rod.role_adult')}</option><option value="hranitel">{t('rod.role_keeper')}</option>
              <option value="podrostok">{t('rod.role_teen')}</option><option value="rebenok">{t('rod.role_child')}</option>
            </select></Field>
            {(newRole === 'rebenok' || newRole === 'podrostok') && <Field label={t('rod.enroll_guardian')}><select className="inp" value={guardian} onChange={(e) => setGuardian(e.target.value)}>
              <option value="">{t('rod.enroll_choose')}</option>
              {data.members.filter((m) => ['glava', 'hranitel', 'vzroslyy'].includes(m.role)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select></Field>}
            <button type="button" className="btn" disabled={saving || !selected || !!selected.linked || !newRole || ((newRole === 'rebenok' || newRole === 'podrostok') && !guardian)} onClick={() => void enroll()}>{t('rod.enroll')}</button>
          </details>
          {saving && <Wait />}
          {!!failure && <Failed error={failure} />}
          {saved && <p role="status">{t('rod.saved')}</p>}
        </form>
      )}
    </section>
  )
}

export function RodPanel(): React.ReactElement {
  const { t } = useTranslation()
  const { data, error, loading, reload } = useLoad(() => rodRequest<RodIdentity>('me'))
  const status = error instanceof ApiError ? error.status : null
  return (
    <Page title={t('rod.title')} lead={t('rod.intro')}>
      {loading && <Wait />}
      {!!error && (
        <div className="warn" role="alert">
          {status === 401 ? <><p>{t('rod.login_needed')}</p><button className="btn" type="button" onClick={() => window.location.assign('/chat?return=%2Frod')}>{t('rod.login')}</button></>
            : status === 403 ? <><p>{t('rod.unlinked')}</p><button className="act" type="button" onClick={reload}>{t('ui.retry')}</button></>
              : status === 503 ? <><p>{t('rod.unavailable')}</p><button className="act" type="button" onClick={reload}>{t('ui.retry')}</button></>
                : <Failed error={error} onRetry={reload} />}
        </div>
      )}
      {!error && data && (
        <>
          <div className="form-end" style={{ marginBottom: '1rem' }}>
            <p>{data.name}</p>
            <a className="link" href="/family/rod/okno/" target="_blank" rel="noopener noreferrer">{t('rod.open')}</a>
          </div>
          <MemoryConsent allowed={!!data.memory_authorized} changed={reload} />
          <FamilyNotes />
          {data.role !== 'rebenok' && data.role !== 'podrostok' && <>
            <RodConnections />
            <RodConfirmations admin={data.role === 'glava' || data.role === 'hranitel'} />
          </>}
          <iframe src="/family/rod/okno/" title={t('rod.frame_title')} style={{ width: '100%', height: '80dvh', minHeight: '30rem', border: '1px solid var(--line)', borderRadius: '.4rem', background: 'var(--paper)' }} />
          {(data.role === 'glava' || data.role === 'hranitel') && <MemberLinks onChange={reload} />}
        </>
      )}
    </Page>
  )
}
