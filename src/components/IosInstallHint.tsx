// iPhone, Safari, не установлено на экран «Домой»: без этого нет уведомлений и голоса.
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon } from '../dom/icons'

const KEY = 'ios-install-hint-dismissed'

function needed(): boolean {
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) return false
  const installed = window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as { standalone?: boolean }).standalone === true
  return !installed && !window.localStorage.getItem(KEY)
}

export function IosInstallHint(): React.ReactElement | null {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!needed()) return
    const id = window.setTimeout(() => setVisible(true), 2000)
    return () => window.clearTimeout(id)
  }, [])

  if (!visible) return null
  return (
    <div className="strip">
      <div className="strip-in" style={{ alignItems: 'flex-start' }}>
        {/* В словаре только <b>: разметку разбираем сами, чужой HTML сюда не вставить. */}
        <p>{t('iosHint.body').split(/<b>(.*?)<\/b>/).map((s, i) => (i % 2 ? <b key={i} style={{ fontWeight: 500 }}>{s}</b> : s))}</p>
        <button
          type="button" className="ico" aria-label={t('common.close')}
          onClick={() => { window.localStorage.setItem(KEY, '1'); setVisible(false) }}
        >
          <Icon name="close" />
        </button>
      </div>
    </div>
  )
}
