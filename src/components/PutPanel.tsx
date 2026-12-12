// «Путь» — долгие цели, которые Адам ведёт вместе с человеком (06.12.2026).
// Окно показывает ровно то, что Адам помнит о пути: можно поправить и забыть.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  govoritSAdamom, putCreate, putGet, putItog, putiList, putPatch, putShag, putVeha, putZapis, zapisZabyt,
  type Put, type ZapisVid,
} from '../api/put'
import { errorText } from '../api/http'
import { Ask, Empty, Failed, Field, Page, Wait } from '../dom/kit'
import { toast } from '../dom/toast'
import { useLoad } from '../dom/useLoad'

const SPHERES = ['zdorove', 'delo', 'rod', 'uchyoba', 'duh', 'dengi', 'otnosheniya', 'tvorchestvo', 'dom', 'drugoe']
const KINDS: ZapisVid[] = ['progress', 'prepyatstvie', 'ozarenie', 'reshenie', 'sverka']
const BLANK = { nazvanie: '', zachem: '', kriterij: '', sfera: '', srok: '', ritm: '7', shag: '', vehi: '' }
const TONE: Record<Put['status'], string> = { open: 'ok', paused: 'wait', resolved: 'ok', abandoned: 'off' }

/** Строка «написал — добавил» для вех, шагов и записей. */
function AddLine({ label, busy, button, before, onAdd }: {
  label: string; busy: boolean; button: string; before?: React.ReactNode; onAdd: (text: string) => Promise<boolean>
}): React.ReactElement {
  const [text, setText] = useState('')
  return (
    <form className="line-add" style={{ flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); void onAdd(text.trim()).then((ok) => { if (ok) setText('') }) }}>
      {before}
      <input className="inp" style={{ flex: '1 1 12rem', width: 'auto' }} aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="btn btn--quiet btn--small" disabled={busy || !text.trim()}>{button}</button>
    </form>
  )
}

function usePutText(): { date: (iso: string | null) => string; sphere: (s: string) => string } {
  const { t, i18n } = useTranslation()
  return {
    date: (iso) => (iso ? new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'),
    sphere: (s) => t(`put.sfera_${s}`, { defaultValue: s }),
  }
}

function PathCard({ path, onChange }: { path: Put; onChange: () => void }): React.ReactElement {
  const { t, i18n } = useTranslation()
  const { date } = usePutText()
  const { data: card, error, reload } = useLoad(() => putGet(path.id), path.id)
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState<ZapisVid>('progress')
  const [ask, setAsk] = useState<{ what: 'resolved' | 'abandoned' } | { what: 'forget'; id: number } | null>(null)

  async function act(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    try {
      await work()
      reload()
      onChange()
      return true
    } catch (e) {
      console.error('[put] не сохранилось:', e)
      toast(errorText(e, t, i18n.language))
      return false
    } finally {
      setBusy(false)
    }
  }

  if (!card) return <div className="row-open">{error ? <Failed error={error} onRetry={reload} /> : <Wait />}</div>
  const p = card.put
  const going = p.status === 'open' || p.status === 'paused'

  return (
    <div className="row-open">
      <div>
        {p.zachem && <p><span className="muted">{t('put.l_zachem')}</span> {p.zachem}</p>}
        {p.kriterij && <p><span className="muted">{t('put.l_kriterij')}</span> {p.kriterij}</p>}
        {going && <p className="muted num">{t('put.l_ritm', { n: p.ritm_dnej ?? 7, d: date(p.sverka_at) })}</p>}
        {p.itog && <p>{p.itog}</p>}
      </div>
      {going && card.analiz.nedostayot.length > 0 && (
        <div className="note">
          <p className="muted">{t('put.l_nedostayot')}</p>
          <ul style={{ listStyle: 'disc', paddingInlineStart: '1.3rem' }}>{card.analiz.nedostayot.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      )}
      <section>
        <h3>{t('put.l_shag')}</h3>
        <p style={{ margin: '0.3rem 0 0.7rem' }}>{p.sleduyushchij_shag || '—'}</p>
        {going && <AddLine label={t('put.f_shag_new')} button={t('common.save')} busy={busy} onAdd={(s) => act(() => putShag(p.id, s))} />}
      </section>
      <section>
        <h3>{t('put.l_vehi')}</h3>
        {card.vehi.map((v) => (
          <label key={v.id} className="check" style={{ display: 'flex' }}>
            <input type="checkbox" checked={v.status === 'resolved'} disabled={busy || v.status !== 'open'} onChange={() => void act(() => putItog(v.id, 'resolved'))} />
            <span>{v.nazvanie}</span>
          </label>
        ))}
        {going && <AddLine label={t('put.f_veha')} button={t('ui.add')} busy={busy} onAdd={(s) => act(() => putVeha(p.id, s))} />}
      </section>
      <section>
        <h3 style={{ marginBottom: '0.5rem' }}>{t('put.l_zhurnal')}</h3>
        {going && (
          <AddLine
            label={t('put.f_zapis')} button={t('ui.add')} busy={busy} onAdd={(s) => act(() => putZapis(p.id, s, kind))}
            before={(
              <select className="inp" style={{ width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value as ZapisVid)} aria-label={t('put.l_zhurnal')}>
                {KINDS.map((v) => <option key={v} value={v}>{t(`put.vid_${v}`)}</option>)}
              </select>
            )}
          />
        )}
        <ul style={{ marginTop: '0.8rem', display: 'grid', gap: '0.9rem' }}>
          {card.zhurnal.map((z) => (
            <li key={z.id} className="note">
              <p className="muted num" style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.8rem', alignItems: 'baseline' }}>
                <span>{date(z.created_at)} · {t(z.avtor === 'adam' ? 'put.avtor_adam' : 'put.avtor_user')} · {t(`put.vid_${z.vid}`, { defaultValue: z.vid })}</span>
                <button type="button" className="act" style={{ marginInlineStart: 'auto' }} disabled={busy} onClick={() => setAsk({ what: 'forget', id: z.id })}>{t('put.zabyt')}</button>
              </p>
              <p style={{ overflowWrap: 'anywhere' }}>{z.tekst}</p>
            </li>
          ))}
        </ul>
      </section>
      <div className="form-end">
        <button type="button" className="btn btn--small" onClick={() => govoritSAdamom(t('put.prefill_sverka', { n: p.nazvanie }))}>{t('put.discuss')}</button>
        {going && (
          <>
            <button type="button" className="btn btn--quiet btn--small" disabled={busy} onClick={() => setAsk({ what: 'resolved' })}>{t('put.resolved_btn')}</button>
            <button type="button" className="act" disabled={busy} onClick={() => void act(() => putPatch(p.id, { status: p.status === 'open' ? 'paused' : 'open' }))}>{t(p.status === 'open' ? 'put.pause' : 'put.resume')}</button>
            <button type="button" className="act" disabled={busy} onClick={() => setAsk({ what: 'abandoned' })}>{t('put.abandon_btn')}</button>
          </>
        )}
      </div>
      {ask?.what === 'forget' && <Ask title={t('put.zabyt_confirm')} yes={t('put.zabyt')} onYes={() => void act(() => zapisZabyt(ask.id))} onClose={() => setAsk(null)} />}
      {(ask?.what === 'resolved' || ask?.what === 'abandoned') && (
        <Ask
          title={p.nazvanie} input={t(ask.what === 'resolved' ? 'put.itog_prompt' : 'put.otpustit_prompt')} yes={t(ask.what === 'resolved' ? 'put.resolved_btn' : 'put.abandon_btn')}
          onYes={(word) => void act(() => putItog(p.id, ask.what as 'resolved' | 'abandoned', word || undefined))} onClose={() => setAsk(null)}
        />
      )}
    </div>
  )
}

export function PutPanel(): React.ReactElement {
  const { t } = useTranslation()
  const { date, sphere } = usePutText()
  const [closed, setClosed] = useState(false)
  const { data, error, loading, reload } = useLoad(() => putiList(closed), String(closed))
  const [openId, setOpenId] = useState<number | null>(null)
  const [writing, setWriting] = useState(false)
  const [draft, setDraft] = useState(BLANK)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const put = (k: keyof typeof BLANK) => (e: { target: { value: string } }): void => setDraft((d) => ({ ...d, [k]: e.target.value }))

  async function create(): Promise<void> {
    setBusy(true)
    setFailure(null)
    try {
      const card = await putCreate({
        nazvanie: draft.nazvanie.trim(),
        zachem: draft.zachem.trim() || undefined,
        kriterij: draft.kriterij.trim() || undefined,
        sfera: draft.sfera || undefined,
        srok: draft.srok || undefined,
        ritm_dnej: Number(draft.ritm) || 7,
        shag: draft.shag.trim() || undefined,
        vehi: draft.vehi.split('\n').map((x) => x.trim()).filter(Boolean),
      })
      setWriting(false)
      setDraft(BLANK)
      setOpenId(card.put.id)
      reload()
    } catch (e) {
      console.error('[put] путь не создан:', e)
      setFailure(e)
    } finally {
      setBusy(false)
    }
  }

  const facts = (p: Put): string => [
    p.sfera && sphere(p.sfera),
    !!p.vehi_vsego && `${t('put.vehi_short')} ${p.vehi_proideno}/${p.vehi_vsego}`,
    p.srok && `${t('put.f_srok')} ${date(p.srok)}`,
    p.analiz && `${t('put.struktura')} ${Math.round(p.analiz.ball * 6)}/6`,
  ].filter(Boolean).join(' · ')

  return (
    <Page title={t('put.title')} lead={t('put.intro')} narrow>
      <div className="page-tools">
        <button type="button" className="btn" onClick={() => govoritSAdamom(t('put.prefill_new'))}>{t('put.start_with_adam')}</button>
        <button type="button" className="act" aria-expanded={writing} onClick={() => setWriting((v) => !v)}>{t('put.start_myself')}</button>
        <label className="check" style={{ marginInlineStart: 'auto' }}>
          <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} />{t('put.show_closed')}
        </label>
      </div>

      {writing && (
        <form className="form" style={{ marginBottom: '3rem' }} onSubmit={(e) => { e.preventDefault(); void create() }}>
          <Field label={t('put.f_nazvanie')}><input className="inp" maxLength={300} value={draft.nazvanie} onChange={put('nazvanie')} /></Field>
          <Field label={t('put.f_zachem')}><textarea className="inp" rows={2} value={draft.zachem} onChange={put('zachem')} /></Field>
          <Field label={t('put.f_kriterij')}><input className="inp" value={draft.kriterij} onChange={put('kriterij')} /></Field>
          <div className="form-2">
            <Field label={t('put.f_sfera')}>
              <select className="inp" value={draft.sfera} onChange={put('sfera')}>
                <option value="">—</option>
                {SPHERES.map((s) => <option key={s} value={s}>{sphere(s)}</option>)}
              </select>
            </Field>
            <Field label={t('put.f_srok')}><input className="inp" type="date" value={draft.srok} onChange={put('srok')} /></Field>
            <Field label={t('put.f_ritm')}><input className="inp" type="number" min={1} max={90} value={draft.ritm} onChange={put('ritm')} /></Field>
          </div>
          <Field label={t('put.f_shag')}><input className="inp" value={draft.shag} onChange={put('shag')} /></Field>
          <Field label={t('put.f_vehi')}><textarea className="inp" rows={3} value={draft.vehi} onChange={put('vehi')} /></Field>
          {!!failure && <Failed error={failure} />}
          <div className="form-end"><button type="submit" className="btn" disabled={busy || !draft.nazvanie.trim()}>{busy ? t('ui.sending') : t('put.create_btn')}</button></div>
        </form>
      )}

      {loading && !data && <Wait />}
      {!!error && <Failed title={t('put.load_failed')} error={error} onRetry={reload} />}
      {!error && data?.length === 0 && <Empty title={t('put.empty')} />}
      {!!data?.length && (
        <ul className="rows">
          {data.map((p) => (
            <li key={p.id}>
              <button type="button" className="row" style={{ flexWrap: 'wrap' }} aria-expanded={openId === p.id} onClick={() => setOpenId(openId === p.id ? null : p.id)}>
                <span className="row-t">{p.nazvanie}</span>
                <span className="row-m state" data-s={TONE[p.status]}>{t(`put.status_${p.status}`)}</span>
                <span className="row-m num" style={{ flexBasis: '100%', whiteSpace: 'normal' }}>{facts(p)}</span>
                {p.status === 'open' && p.sleduyushchij_shag && <span style={{ flexBasis: '100%' }}>{t('put.l_shag')}: {p.sleduyushchij_shag}</span>}
                {!!p.analiz?.signaly.length && <span className="bad" style={{ flexBasis: '100%' }}>{p.analiz.signaly.join(' · ')}</span>}
              </button>
              {openId === p.id && <PathCard path={p} onChange={reload} />}
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
