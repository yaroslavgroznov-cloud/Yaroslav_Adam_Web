import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { jsonOrError } from '../api/http'
import { Failed, Field } from '../dom/kit'

/** Передаёт только собственное сообщение, после просмотра и явного согласия. */
export function ShareToRod({ text }: { text: string }): React.ReactElement {
  const { t } = useTranslation()
  const [value, setValue] = useState(text.slice(0, 1800))
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<unknown>(null)
  const requestId = useRef<string | null>(null)
  async function share(): Promise<void> {
    if (!consent || busy || !value.trim()) return
    setBusy(true)
    setError(null)
    requestId.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/family/rod/share', { method: 'POST', credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value, request_id: requestId.current, consent: true }),
      })
      const result = await jsonOrError<{ status: string }>(response)
      setStatus(result.status === 'podtverzhdeno' ? t('rod.share_done')
        : result.status === 'gipoteza' ? t('rod.share_guardian') : t('rod.share_interrupted'))
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <details className="sect">
    <summary className="link">{t('rod.share_button')}</summary>
    <p>{t('rod.share_note')}</p>
    <form onSubmit={(e) => { e.preventDefault(); void share() }}>
      <Field label={t('rod.share_preview')}><textarea className="inp" rows={4} maxLength={1800} required value={value}
        onChange={(e) => { setValue(e.target.value); setConsent(false); setStatus(''); requestId.current = null }} /></Field>
      <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {t('rod.share_consent')}</label>
      <div className="form-end"><button className="btn" disabled={busy || !consent || !value.trim() || !!status}>{t('rod.share_button')}</button></div>
      {status && <p role="status">{status}</p>}
      {!!error && <Failed error={error} />}
    </form>
  </details>
}
