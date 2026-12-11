// Семья зовёт: полоска над страницей, пока не отмечено прочитанным.
import React from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import type { FamilyCall } from '../api/family'

function ago(iso: string, t: TFunction): string {
  const sec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (sec < 60) return t('familyInbox.ago_sec', { n: sec })
  if (sec < 3600) return t('familyInbox.ago_min', { n: Math.floor(sec / 60) })
  if (sec < 86400) return t('familyInbox.ago_hour', { n: Math.floor(sec / 3600) })
  return t('familyInbox.ago_day', { n: Math.floor(sec / 86400) })
}

export function FamilyInbox({ calls, onSeen }: {
  calls: FamilyCall[]; onSeen: (id: number) => void
}): React.ReactElement | null {
  const { t } = useTranslation()
  if (calls.length === 0) return null

  return (
    <div className="strip" role="status">
      {calls.map((c) => (
        <div key={c.id} className="strip-in strip-in--fold">
          <p>
            <strong style={{ fontWeight: 500, color: 'var(--head)' }}>{t('familyInbox.calling_you', { name: c.by_name })}</strong>{' '}
            <span className="muted">{ago(c.called_at, t)}</span>
            {c.message && <span style={{ display: 'block' }}>«{c.message}»</span>}
          </p>
          <button type="button" className="act" onClick={() => onSeen(c.id)}>{t('familyInbox.mark_seen')}</button>
        </div>
      ))}
    </div>
  )
}
