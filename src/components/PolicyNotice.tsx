// Новая редакция политики: объявление сверху у каждого вошедшего, пока не закроет (§12.2.1 политики).
// Следующая редакция — поменять VERSION, UNTIL и слова policy.* в словарях.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon } from '../dom/icons'

const VERSION = '1.3'
const KEY = 'adam.politika.prochtena'
/** Позже о ней узнают уже из самой политики. */
const UNTIL = Date.parse('2027-03-01T00:00:00Z')

function unseen(): boolean {
  if (Date.now() > UNTIL) return false
  try { return localStorage.getItem(KEY) !== VERSION } catch { return true }
}

export function PolicyNotice(): React.ReactElement | null {
  const { t, i18n } = useTranslation()
  const [visible, setVisible] = useState(unseen)
  if (!visible) return null

  function close(): void {
    try { localStorage.setItem(KEY, VERSION) } catch { /* закрытое хранилище: покажем в следующий раз */ }
    setVisible(false)
  }
  return (
    <div className="strip" role="region" aria-label={t('policy.title')}>
      <div className="strip-in" style={{ alignItems: 'flex-start' }}>
        <p>
          {t('policy.notice')}{' '}
          <a className="link" href={['uk', 'ru'].includes(i18n.language.slice(0, 2)) ? '/privacy' : '/privacy-en'} target="_blank" rel="noopener">{t('policy.read')}</a>
        </p>
        <button type="button" className="ico" aria-label={t('common.close')} onClick={close}><Icon name="close" /></button>
      </div>
    </div>
  )
}
