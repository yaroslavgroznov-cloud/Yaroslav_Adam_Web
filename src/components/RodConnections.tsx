import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, jsonOrError } from '../api/http'
import { Failed, Field, Wait } from '../dom/kit'
import { useLoad } from '../dom/useLoad'

async function request<T>(path: string, body?: object): Promise<T> {
  return jsonOrError<T>(await fetch('/family/rod/' + path, {
    credentials: 'include', headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  }))
}
interface Connection { id: string; plugin: string; enabled: number; daily: number; error: string | null; last_success: number | null }

export function RodConnections(): React.ReactElement {
  const { t } = useTranslation()
  const { data, error, loading, reload } = useLoad(() => request<{ connections: Connection[] }>('connections'))
  const [plugin, setPlugin] = useState('immich')
  const [url, setUrl] = useState('')
  const [secret, setSecret] = useState('')
  const [entities, setEntities] = useState('')
  const [services, setServices] = useState('')
  const [circle, setCircle] = useState('lichnoe')
  const [daily, setDaily] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const id = window.setInterval(reload, 15000)
    return () => window.clearInterval(id)
  }, [reload])
  const csv = (s: string): string[] => s.split(',').map((x) => x.trim()).filter(Boolean)
  async function act(path: string, body: object): Promise<void> {
    setBusy(true); setFailure(null); setNotice('')
    try { await request(path, body); reload(); setNotice(t('rod.source_updated')) }
    catch (e) { setFailure(e) } finally { setBusy(false) }
  }
  async function connect(): Promise<void> {
    setBusy(true); setFailure(null); setNotice('')
    try {
      await request('connections', { plugin, secret, daily, config: { url, krug: circle,
        entities: csv(entities), services: csv(services) } })
      setSecret(''); reload(); setNotice(t('rod.source_updated'))
    } catch (e) { setFailure(e) } finally { setBusy(false) }
  }
  return <section className="sect">
    <h2>{t('rod.sources')}</h2><p>{t('rod.sources_note')}</p>
    {loading && <Wait />}{!!error && <Failed error={error} onRetry={reload} />}
    {data?.connections.map((c) => <article className="card sect" key={c.id}>
      <strong>{c.plugin === 'immich' ? 'Immich' : 'Home Assistant'}</strong>
      <p>{c.enabled ? (c.error === 'running' ? t('rod.source_running') : c.error ? t('rod.source_failed') : t('rod.source_ready')) : t('rod.source_revoked')}</p>
      {c.last_success && <p>{t('rod.source_last')} {new Date(c.last_success * 1000).toLocaleString()}</p>}
      {!!c.enabled && <div className="form-end">
        <button className="btn" type="button" disabled={busy || c.error === 'running'} onClick={() => void act(`connections/${c.id}/sync`, {})}>{t('rod.source_sync')}</button>
        <button className="act" type="button" disabled={busy} onClick={() => void act(`connections/${c.id}/revoke`, {})}>{t('rod.source_revoke')}</button>
      </div>}
      {!!c.enabled && c.plugin === 'home_assistant' && <DeviceCommand cid={c.id} />}
    </article>)}
    <details><summary>{t('rod.source_add')}</summary>
      <form onSubmit={(e) => { e.preventDefault(); void connect() }}>
        <Field label={t('rod.source_kind')}><select className="inp" value={plugin} onChange={(e) => setPlugin(e.target.value)}><option value="immich">Immich</option><option value="home_assistant">Home Assistant</option></select></Field>
        <Field label={t('rod.source_url')}><input className="inp" type="url" value={url} required maxLength={2000} onChange={(e) => setUrl(e.target.value)} /></Field>
        <Field label={t('rod.source_key')}><input className="inp" type="password" value={secret} autoComplete="off" required maxLength={8192} onChange={(e) => setSecret(e.target.value)} /></Field>
        {plugin === 'home_assistant' && <>
          <Field label={t('rod.source_entities')}><input className="inp" value={entities} placeholder="light.living_room, sensor.temperature" required onChange={(e) => setEntities(e.target.value)} /></Field>
          <Field label={t('rod.source_services')}><input className="inp" value={services} placeholder="light.turn_on, light.turn_off" onChange={(e) => setServices(e.target.value)} /></Field>
        </>}
        <Field label={t('rod.source_circle')}><select className="inp" value={circle} onChange={(e) => setCircle(e.target.value)}>
          <option value="lichnoe">{t('rod.circle_private')}</option><option value="vzroslye">{t('rod.circle_adults')}</option><option value="rod">{t('rod.circle_family')}</option>
        </select></Field>
        <label><input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} /> {t('rod.source_daily')}</label>
        <div className="form-end"><button className="btn" disabled={busy}>{t('rod.source_add')}</button></div>
      </form>
    </details>
    {notice && <p role="status">{notice}</p>}{!!failure && <Failed error={failure} />}
  </section>
}

function DeviceCommand({ cid }: { cid: string }): React.ReactElement {
  const { t } = useTranslation()
  const [service, setService] = useState('')
  const [entity, setEntity] = useState('')
  const [parameters, setParameters] = useState('{}')
  const [receipt, setReceipt] = useState<{ id: string; approval: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [finished, setFinished] = useState(false)
  async function send(execute = false): Promise<void> {
    setBusy(true); setError(null)
    try {
      if (execute && receipt) {
        setFinished(true)
        await request(`commands/${receipt.id}/execute`, {})
      } else {
        const result = await request<{ id: string; approval: string }>(`connections/${cid}/command`, {
          payload: { service, entity_id: entity, data: JSON.parse(parameters) },
        })
        setReceipt(result)
      }
    } catch (e) {
      setError(e)
      if (execute && e instanceof ApiError && e.status === 403) setFinished(false)
    } finally { setBusy(false) }
  }
  return <details><summary>{t('rod.device_command')}</summary>
    <p>{t('rod.device_note')}</p>
    <form onSubmit={(e) => { e.preventDefault(); void send() }}>
      <Field label={t('rod.device_service')}><input className="inp" value={service} required disabled={!!receipt} onChange={(e) => setService(e.target.value)} /></Field>
      <Field label={t('rod.device_entity')}><input className="inp" value={entity} required disabled={!!receipt} onChange={(e) => setEntity(e.target.value)} /></Field>
      <Field label={t('rod.device_parameters')}><textarea className="inp" value={parameters} rows={3} maxLength={8000} disabled={!!receipt} onChange={(e) => setParameters(e.target.value)} /></Field>
      {!receipt && <button className="btn" disabled={busy}>{t('rod.device_request')}</button>}
    </form>
    {receipt && <><p>{t('rod.device_pending')} {receipt.approval}</p><button className="btn" type="button" disabled={busy || finished} onClick={() => void send(true)}>{t('rod.device_execute')}</button></>}
    {finished && !error && !busy && <p role="status">{t('rod.device_done')}</p>}
    {!!error && <><Failed error={error} />{finished && <p>{t('rod.device_unknown')}</p>}</>}
  </details>
}

export function RodConfirmations({ admin }: { admin: boolean }): React.ReactElement {
  const { t } = useTranslation()
  const { data, error, reload } = useLoad(() => request<{ proposals: { id: string; znachenie: string; kto_izvlek: string }[] }>('proposals'))
  const approval = useLoad<{ approvals: Record<string, { cel: string; payload?: object }> }>(() => admin ? request('approvals') : Promise.resolve({ approvals: {} }))
  const [failure, setFailure] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  async function confirm(path: string, id: string): Promise<void> {
    setBusy(true); setFailure(null)
    try { await request(path, { id }); reload(); approval.reload() }
    catch (e) { setFailure(e) } finally { setBusy(false) }
  }
  return <section className="sect"><h2>{t('rod.confirmations')}</h2>
    <p>{t('rod.confirmations_note')}</p>
    {!!error && <Failed error={error} onRetry={reload} />}
    {data?.proposals.map((p) => <article className="card sect" key={p.id}><p style={{ whiteSpace: 'pre-wrap' }}>{p.znachenie}</p><small>{p.kto_izvlek}</small><div><button className="btn" disabled={busy} onClick={() => void confirm('confirm-fact', p.id)}>{t('rod.confirm')}</button></div></article>)}
    {Object.entries(approval.data?.approvals ?? {}).map(([id, a]) => <article className="card sect" key={id}><p style={{ overflowWrap: 'anywhere' }}>{a.cel}</p>{a.payload && <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(a.payload, null, 2)}</pre>}<button className="btn" disabled={busy} onClick={() => void confirm('confirm-action', id)}>{t('rod.confirm')}</button></article>)}
    {!!failure && <Failed error={failure} />}
  </section>
}
