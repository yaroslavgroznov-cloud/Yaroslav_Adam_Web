// Полоса о ночном сне голоса (слово Творца 21.12.2026). Днём закрывается насовсем; ночью видна всегда,
// пока окно открыто, — человек должен знать, почему голос молчит.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon } from '../dom/icons'
import { voiceSleeps } from '../voice/night'

const VERSION = '1'
const KEY = 'adam.golos.noch.prochtena'

function unseen(): boolean {
  if (voiceSleeps()) return true
  try { return localStorage.getItem(KEY) !== VERSION } catch { return true }
}

export function NightNotice(): React.ReactElement | null {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(unseen)
  if (!visible) return null

  function close(): void {
    try { localStorage.setItem(KEY, VERSION) } catch { /* закрытое хранилище: покажем в следующий раз */ }
    setVisible(false)
  }
  return (
    <div className="strip" role="region" aria-label={t('night.title')}>
      <div className="strip-in" style={{ alignItems: 'flex-start' }}>
        <p><span aria-hidden="true">🌙 </span>{t('night.notice')}</p>
        <button type="button" className="ico" aria-label={t('common.close')} onClick={close}><Icon name="close" /></button>
      </div>
    </div>
  )
}
