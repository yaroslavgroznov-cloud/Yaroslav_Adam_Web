// «Модель Адама» — выбор пользователем, какой LLM думает Адам (ТЗ-2026-12-14-03, 15.12.2026).
// Слово Творца 14.12: «Каким ЛЛМ пользователь хочет, чтобы думал Адам, — со всеми
// вытекающими последствиями». Поэтому у каждой модели на виду: провайдер, страна,
// хранение данных, цена ответа и множитель квоты. Первый выбор модели из новой
// юрисдикции — только через окно согласия; без «Согласен» выбор не сохраняется.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError, errorText } from '../api/http'
import { katalogModeley, vybratModel, type Katalog, type ModelVKataloge } from '../api/modeli'
import { Failed, Modal, Wait } from '../dom/kit'
import { useLoad } from '../dom/useLoad'

function politikaHref(lang: string): string {
  return ['uk', 'ru'].includes(lang.slice(0, 2)) ? '/privacy' : '/privacy-en'
}

export function SoglasieOkno({ m, onYes, onClose, busy }: {
  m: ModelVKataloge; onYes: () => void; onClose: () => void; busy: boolean
}): React.ReactElement {
  const { t, i18n } = useTranslation()
  return (
    <Modal title={t('modeli.soglasie_title')} onClose={onClose} keep>
      <p>{t('modeli.soglasie_text', { provajder: m.provajder, strana: m.strana })}</p>
      <p className="muted">{t('modeli.hranenie')}: {m.hranenie}</p>
      <p><a className="link" href={politikaHref(i18n.language)} target="_blank" rel="noreferrer">{t('modeli.politika_link')}</a></p>
      <div className="panel-end">
        <button type="button" className="btn btn--quiet btn--small" onClick={onClose}>{t('ui.cancel')}</button>
        <button type="button" className="btn btn--small" data-first="" disabled={busy} onClick={onYes}>{t('modeli.soglasen')}</button>
      </div>
    </Modal>
  )
}

export function ModelPage(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const load = useLoad<Katalog>(katalogModeley)
  const [ask, setAsk] = useState<ModelVKataloge | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pick(m: ModelVKataloge, soglasie: boolean): Promise<void> {
    setBusy(true)
    setError('')
    try {
      load.set(await vybratModel(m.id, soglasie))
      setAsk(null)
    } catch (e) {
      if (e instanceof ApiError && e.detail.kod === 'nuzhno_soglasie') setAsk(m)
      else setError(e instanceof ApiError && e.detail.message ? e.detail.message : errorText(e, t, i18n.language))
    } finally {
      setBusy(false)
    }
  }

  if (load.loading && !load.data) return <div className="page"><Wait /></div>
  if (!load.data) return <div className="page"><Failed error={load.error} onRetry={load.reload} /></div>
  const k = load.data

  return (
    <div className="page page--narrow">
      <p>{t('modeli.lead')}</p>
      {k.tvorets && <p className="muted">{t('modeli.tvorets')}</p>}
      {!k.tvorets && !k.vybor_otkryt && <p className="muted">{t('modeli.po_podpiske')}</p>}
      {!k.tvorets && k.vybor_otkryt && (
        <p className="muted">{t('modeli.byudzhet', { est: k.potracheno_edinic, iz: k.byudzhet_edinic })}</p>
      )}
      {error && <p role="alert" className="bad">{error}</p>}
      <div role="radiogroup" aria-label={t('modeli.title')}>
        {k.modeli.map((m) => {
          const on = m.id === k.vybrana
          const zakryto = k.tvorets || (!k.vybor_otkryt && !m.umolchanie)
          return (
            <button
              key={m.id} type="button" role="radio" aria-checked={on} disabled={zakryto || busy || on}
              className="cab-item" style={{ display: 'block', width: '100%', textAlign: 'start', marginBlock: '0.5rem', opacity: zakryto && !on ? 0.6 : 1 }}
              onClick={() => { void pick(m, false) }}
            >
              <strong>{m.imya}</strong>{m.umolchanie && <> · {t('modeli.umolchanie')}</>}{on && <> · ✓ {t('modeli.vybrana')}</>}
              <br />
              <span>{m.provajder}, {m.strana} — {m.cherez}</span>
              <br />
              <span className="muted">
                ×{m.mnozhitel} · ≈${m.cena_otveta_usd.toFixed(3)} {t('modeli.za_otvet')}
                {m.vidit_kartinki && <> · 🖼 {t('modeli.kartinki')}</>}
              </span>
              <br />
              <small className="muted">{t('modeli.hranenie')}: {m.hranenie}</small>
            </button>
          )
        })}
        <div className="cab-item" aria-disabled="true" style={{ marginBlock: '0.5rem', opacity: 0.7 }}>
          <strong>{t('modeli.lokalno_title')}</strong>
          <br />
          <span className="muted">{t('modeli.lokalno_text')}</span>
        </div>
      </div>
      <p className="muted"><a className="link" href={politikaHref(i18n.language)}>{t('modeli.politika_link')}</a> · v{k.politika_versiya}</p>
      {ask && <SoglasieOkno m={ask} busy={busy} onClose={() => setAsk(null)} onYes={() => { void pick(ask, true) }} />}
    </div>
  )
}

/** Окно согласия на модель по умолчанию при первом входе (политика §4.4: запись, а не слова). */
export function SoglasieUmolchaniya(): React.ReactElement | null {
  const [k, setK] = useState<Katalog | null>(null)
  const [busy, setBusy] = useState(false)
  const [skryt, setSkryt] = useState(false)
  React.useEffect(() => {
    katalogModeley().then(setK, (e: unknown) => console.error('[modeli] каталог не загрузился:', e))
  }, [])
  if (!k || skryt || !k.nuzhno_soglasie_umolchaniya) return null
  const m = k.modeli.find((x) => x.umolchanie)
  if (!m) return null
  return (
    <SoglasieOkno
      m={m} busy={busy} onClose={() => setSkryt(true)}
      onYes={() => {
        setBusy(true)
        vybratModel(m.id, true).then(setK, (e: unknown) => console.error('[modeli] согласие не записано:', e))
          .finally(() => setBusy(false))
      }}
    />
  )
}
