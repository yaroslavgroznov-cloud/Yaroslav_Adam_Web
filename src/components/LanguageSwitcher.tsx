import React from 'react'
import { useTranslation } from 'react-i18next'

import { Modal } from '../dom/kit'
import { LANGUAGES, STORAGE_KEY } from '../i18n'

export function LanguageSwitcher({ onClose }: { onClose: () => void }): React.ReactElement {
  const { t, i18n } = useTranslation()
  return (
    <Modal title={t('languageSwitcher.title')} onClose={onClose}>
      <div role="radiogroup" aria-label={t('languageSwitcher.title')}>
        {LANGUAGES.map((l) => (
          <label key={l.code} className="pick">
            <input
              type="radio" name="ui-lang" value={l.code} checked={i18n.language === l.code}
              data-first={i18n.language === l.code ? '' : undefined}
              onChange={() => {
                window.localStorage.setItem(STORAGE_KEY, l.code)
                void i18n.changeLanguage(l.code)
              }}
            />
            <span lang={l.code} dir={l.rtl ? 'rtl' : 'ltr'}>{l.nativeName}</span>
          </label>
        ))}
      </div>
      <div className="panel-end">
        <button type="button" className="btn btn--small" onClick={onClose}>{t('ui.done')}</button>
      </div>
    </Modal>
  )
}
