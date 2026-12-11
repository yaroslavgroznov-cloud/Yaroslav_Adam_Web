// «Позвать своего»: выбрать, сказать слово, отправить. Адресат — id, не почта.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { familyCall, familyMembers } from '../api/family'
import { Empty, Failed, Field, Modal, Wait } from '../dom/kit'
import { toast } from '../dom/toast'
import { useLoad } from '../dom/useLoad'

export function CallFamilyModal({ onClose }: { onClose: () => void }): React.ReactElement {
  const { t } = useTranslation()
  const { data, error, reload } = useLoad(familyMembers)
  const [picked, setPicked] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const members = data?.filter((m) => m.is_active && m.can_be_called) ?? []
  const id = picked ?? members[0]?.id

  async function send(): Promise<void> {
    if (id === undefined) return
    setBusy(true)
    setFailure(null)
    try {
      const call = await familyCall(id, message.trim() || null)
      const name = members.find((m) => m.id === id)?.display_name ?? ''
      toast(t(call.email_delivered ? 'familyCall.called_delivered' : 'familyCall.called_no_email', { name }))
      onClose()
    } catch (e) {
      setFailure(e)
      setBusy(false)
    }
  }

  return (
    <Modal title={t('familyCall.title')} onClose={onClose} keep>
      {!data && !error && <Wait text={t('familyCall.loading_members')} />}
      {!!error && <Failed title={t('familyCall.load_failed')} error={error} onRetry={reload} />}
      {data && members.length === 0 && <Empty title={t('ui.nobody_to_call')} />}
      {members.length > 0 && (
        <form onSubmit={(e) => { e.preventDefault(); void send() }} className="form">
          <fieldset>
            <legend className="muted" style={{ marginBottom: '0.4rem' }}>{t('familyCall.who_to_call')}</legend>
            {members.map((m) => (
              <label key={m.id} className="pick">
                <input type="radio" name="family-call" checked={id === m.id} onChange={() => setPicked(m.id)} data-first={id === m.id ? '' : undefined} />
                <span>{m.display_name}{m.relation && <span className="muted"> · {m.relation}</span>}</span>
              </label>
            ))}
          </fieldset>
          <Field label={t('familyCall.message_label')}>
            <textarea className="inp" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('familyCall.message_placeholder')} />
          </Field>
          {!!failure && <Failed title={t('familyCall.send_failed')} error={failure} />}
          <div className="panel-end">
            <button type="submit" className="btn btn--small" disabled={busy}>{busy ? t('ui.sending') : t('familyCall.send_btn')}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
