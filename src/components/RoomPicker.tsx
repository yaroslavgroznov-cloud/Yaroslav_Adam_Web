import React from 'react'
import { useTranslation } from 'react-i18next'

import type { RoomInfo } from '../api/adam'

export function RoomPicker({ rooms, value, onChange, disabled }: {
  rooms: RoomInfo[]
  value: string
  onChange: (slug: string) => void
  disabled?: boolean
}): React.ReactElement {
  const { t } = useTranslation()
  const label = t('header.room_label').replace(/\s*[:：]\s*$/, '')
  return (
    <div className="room">
      <select className="inp" aria-label={label} title={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {rooms.map((r) => <option key={r.slug} value={r.slug}>{t(`rooms.${r.slug}`, { defaultValue: r.name })}</option>)}
      </select>
    </div>
  )
}
