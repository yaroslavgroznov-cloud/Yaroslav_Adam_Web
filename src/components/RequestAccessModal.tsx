// Заявка на закрытый кабинет (F.70). Ответ приходит на почту.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cabinetRequestAccess } from '../api/cabinets'
import { Failed, Field, Modal } from '../dom/kit'

interface Props {
  cabinetSlug: string
  cabinetName: string
  initialEmail?: string
  onClose: () => void
}

export function RequestAccessModal({ cabinetSlug, cabinetName, initialEmail = '', onClose }: Props): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [email, setEmail] = useState(initialEmail)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [wrongEmail, setWrongEmail] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [done, setDone] = useState<string | null>(null)

  async function submit(): Promise<void> {
    const to = email.trim()
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)
    setWrongEmail(!ok)
    if (!ok) return
    setBusy(true)
    setFailure(null)
    try {
      setDone((await cabinetRequestAccess(cabinetSlug, to, message.trim() || undefined)).message)
    } catch (e) {
      setFailure(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={cabinetName} onClose={onClose} keep={done === null}>
      {done !== null ? (
        <>
          {/* Бэкенд отвечает по-русски: на других языках говорим своё. */}
          <p role="status">{['ru', 'uk'].includes(i18n.language) && done ? done : t('grant_request.sla_note')}</p>
          <div className="panel-end">
            <button type="button" className="btn btn--small" onClick={onClose}>{t('grant_request.close')}</button>
          </div>
        </>
      ) : (
        <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <p>{t('grant_request.intro')}</p>
          <Field label={t('grant_request.email_label')}>
            <input
              className="inp" type="email" autoComplete="email" dir="ltr" data-first={initialEmail ? undefined : ''} value={email}
              onChange={(e) => { setEmail(e.target.value); setWrongEmail(false) }} aria-invalid={wrongEmail}
            />
          </Field>
          {wrongEmail && <p className="bad" role="alert">{t('grant_request.invalid_email')}</p>}
          <Field label={t('grant_request.message_label')}>
            <textarea
              className="inp" rows={3} maxLength={2000} value={message} data-first={initialEmail ? '' : undefined}
              onChange={(e) => setMessage(e.target.value)} placeholder={t('grant_request.message_placeholder')}
            />
          </Field>
          {!!failure && <Failed title={t('grant_request.failed')} error={failure} />}
          <div className="panel-end">
            <button type="button" className="btn btn--quiet btn--small" onClick={onClose}>{t('ui.cancel')}</button>
            <button type="submit" className="btn btn--small" disabled={busy}>{busy ? t('ui.sending') : t('grant_request.submit')}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
