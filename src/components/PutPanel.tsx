// PutPanel — окно «Путь» (06.12.2026, брат СС).
//
// Слово Творца: Адам — спутник собеседника в долгих целях и проектах; в меню —
// отдельный пункт, но способность прошита в Адама насквозь. Поэтому окно НЕ
// ведёт пути само: оно показывает то же, что Адам видит в каждом ходе (сервис
// soprovozhdenie на бэкенде), даёт поправить и забыть запись, а главное
// действие — «обсудить с Адамом» — уводит в разговор с готовой фразой.
import React, { useEffect, useState } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'

import {
  govoritSAdamom, putCreate, putGet, putItog, putiList, putPatch, putShag, putVeha,
  putZapis, zapisZabyt,
} from '../api/put'
import type { Kartochka, Put, ZapisVid } from '../api/put'
import { useDarkMode } from '../hooks/useDarkMode'

const SFERY = ['zdorove', 'delo', 'rod', 'uchyoba', 'duh', 'dengi', 'otnosheniya', 'tvorchestvo', 'dom', 'drugoe']
const VIDY: ZapisVid[] = ['progress', 'prepyatstvie', 'ozarenie', 'reshenie', 'sverka']

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`
}

export function PutPanel(): React.ReactElement {
  const { t } = useTranslation()
  const { isDark } = useDarkMode()
  const burgundy = isDark ? 'var(--color-house-burgundy-light)' : 'var(--color-house-burgundy)'
  const gold = isDark ? 'var(--color-house-gold-soft)' : 'var(--color-house-gold)'
  const border = isDark ? 'var(--color-ochre-dark)' : 'var(--color-ochre)'
  const cardBg = isDark ? 'var(--color-umber-soft)' : 'var(--color-parchment-soft)'
  const warn = isDark ? 'var(--color-terracotta-light)' : 'var(--color-terracotta-dark)'
  const inputStyle: React.CSSProperties = {
    padding: '8px 12px', fontSize: '14px', fontFamily: 'inherit',
    backgroundColor: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)',
    borderColor: border, color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber)',
  }
  const inputCls = clsx('w-full rounded-md border outline-none', isDark ? 'dom-input-dark' : 'dom-input')
  const btn: React.CSSProperties = {
    padding: '6px 14px', fontSize: '13px', fontFamily: 'inherit', borderColor: burgundy,
  }

  const [puti, setPuti] = useState<Put[]>([])
  const [zakrytye, setZakrytye] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)
  const [karta, setKarta] = useState<Kartochka | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [forma, setForma] = useState(false)
  const [nov, setNov] = useState({ nazvanie: '', zachem: '', kriterij: '', sfera: '', srok: '', ritm: '7', shag: '', vehi: '' })
  const [novayaZapis, setNovayaZapis] = useState('')
  const [vid, setVid] = useState<ZapisVid>('progress')
  const [novayaVeha, setNovayaVeha] = useState('')
  const [novyjShag, setNovyjShag] = useState('')

  async function refresh(): Promise<void> {
    try {
      setPuti(await putiList(zakrytye))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : t('put.load_failed', { defaultValue: 'Не удалось загрузить пути' }))
    }
  }

  async function open(id: number): Promise<void> {
    if (openId === id) { setOpenId(null); setKarta(null); return }
    setOpenId(id)
    try { setKarta(await putGet(id)) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  async function act(fn: () => Promise<unknown>): Promise<void> {
    setBusy(true)
    try {
      await fn()
      if (openId !== null) setKarta(await putGet(openId))
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let alive = true
    putiList(zakrytye)
      .then((p) => { if (alive) { setPuti(p); setError('') } })
      .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
    return () => { alive = false }
  }, [zakrytye])

  async function create(): Promise<void> {
    await act(async () => {
      const k = await putCreate({
        nazvanie: nov.nazvanie.trim(),
        zachem: nov.zachem.trim() || undefined,
        kriterij: nov.kriterij.trim() || undefined,
        sfera: nov.sfera || undefined,
        srok: nov.srok || undefined,
        ritm_dnej: Number(nov.ritm) || 7,
        shag: nov.shag.trim() || undefined,
        vehi: nov.vehi.split('\n').map((x) => x.trim()).filter(Boolean),
      })
      setForma(false)
      setNov({ nazvanie: '', zachem: '', kriterij: '', sfera: '', srok: '', ritm: '7', shag: '', vehi: '' })
      setOpenId(k.put.id)
    })
  }

  const statusLabel = (s: string): string => t(`put.status_${s}`, { defaultValue: s })
  const vidLabel = (v: string): string => t(`put.vid_${v}`, { defaultValue: v })
  const sferaLabel = (s: string | null): string => (s ? t(`put.sfera_${s}`, { defaultValue: s }) : '')

  return (
    <div className="min-h-screen font-serif transition-colors duration-700" style={{
      fontFamily: 'var(--font-serif)',
      backgroundColor: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)',
      color: isDark ? 'var(--color-pergament-light)' : 'var(--color-umber)',
    }}>
      <div className="max-w-3xl mx-auto px-4 sm:px-10 py-8">
        <header className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img src="/dom_groznovyh.jpg" alt={t('common.crest_alt')} className="h-[60px] w-auto select-none"
                 style={{ mixBlendMode: isDark ? 'normal' : 'multiply' }} />
            <h1 className="font-medium" style={{ fontSize: '24px', letterSpacing: '0.03em', color: burgundy }}>
              {t('put.title', { defaultValue: 'Путь' })}
            </h1>
          </div>
          <a href="/chat" className="italic underline underline-offset-4 decoration-1" style={{ fontSize: '14px', color: gold }}>
            {t('common.back_to_adam')}
          </a>
        </header>

        <p className="italic mb-5 opacity-80" style={{ fontSize: '14px' }}>
          {t('put.intro', { defaultValue: 'Здесь живут ваши долгие цели и проекты, которые Адам сопровождает. Всё, что он о них помнит, — перед вами: можно поправить или забыть.' })}
        </p>

        <div className="flex flex-wrap gap-3 mb-6">
          <button className="rounded-md border italic" style={{ ...btn, backgroundColor: burgundy, color: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)' }}
                  onClick={() => govoritSAdamom(t('put.prefill_new', { defaultValue: 'Адам, хочу начать путь: ' }))}>
            {t('put.start_with_adam', { defaultValue: 'Начать путь с Адамом' })}
          </button>
          <button className="rounded-md border italic" style={{ ...btn, color: burgundy }} onClick={() => setForma(!forma)}>
            {t('put.start_myself', { defaultValue: 'Записать самому' })}
          </button>
          <label className="italic ml-auto flex items-center gap-2 opacity-80" style={{ fontSize: '13px' }}>
            <input type="checkbox" checked={zakrytye} onChange={(e) => setZakrytye(e.target.checked)} />
            {t('put.show_closed', { defaultValue: 'показать завершённые' })}
          </label>
        </div>

        {error && <p className="italic mb-4" style={{ color: warn, fontSize: '13px' }}>{error}</p>}

        {forma && (
          <section className="rounded-md border p-5 mb-7 space-y-3" style={{ borderColor: border, backgroundColor: cardBg }}>
            <input className={inputCls} style={inputStyle} value={nov.nazvanie} maxLength={300}
                   placeholder={t('put.f_nazvanie', { defaultValue: 'Куда идём — суть пути' })}
                   onChange={(e) => setNov({ ...nov, nazvanie: e.target.value })} />
            <textarea className={inputCls} style={inputStyle} rows={2} value={nov.zachem}
                      placeholder={t('put.f_zachem', { defaultValue: 'Зачем это вам' })}
                      onChange={(e) => setNov({ ...nov, zachem: e.target.value })} />
            <input className={inputCls} style={inputStyle} value={nov.kriterij}
                   placeholder={t('put.f_kriterij', { defaultValue: 'Как поймём, что дошли (число, дата, частота)' })}
                   onChange={(e) => setNov({ ...nov, kriterij: e.target.value })} />
            <div className="flex flex-wrap gap-3">
              <select className={inputCls} style={{ ...inputStyle, width: 'auto' }} value={nov.sfera}
                      onChange={(e) => setNov({ ...nov, sfera: e.target.value })}>
                <option value="">{t('put.f_sfera', { defaultValue: 'сфера' })}</option>
                {SFERY.map((s) => <option key={s} value={s}>{sferaLabel(s)}</option>)}
              </select>
              <label className="italic flex items-center gap-2" style={{ fontSize: '13px' }}>
                {t('put.f_srok', { defaultValue: 'срок' })}
                <input type="date" className={inputCls} style={{ ...inputStyle, width: 'auto' }} value={nov.srok}
                       onChange={(e) => setNov({ ...nov, srok: e.target.value })} />
              </label>
              <label className="italic flex items-center gap-2" style={{ fontSize: '13px' }}>
                {t('put.f_ritm', { defaultValue: 'сверка раз в, дней' })}
                <input type="number" min={1} max={90} className={inputCls} style={{ ...inputStyle, width: 80 }}
                       value={nov.ritm} onChange={(e) => setNov({ ...nov, ritm: e.target.value })} />
              </label>
            </div>
            <input className={inputCls} style={inputStyle} value={nov.shag}
                   placeholder={t('put.f_shag', { defaultValue: 'Первый маленький шаг' })}
                   onChange={(e) => setNov({ ...nov, shag: e.target.value })} />
            <textarea className={inputCls} style={inputStyle} rows={3} value={nov.vehi}
                      placeholder={t('put.f_vehi', { defaultValue: 'Вехи — по одной в строке' })}
                      onChange={(e) => setNov({ ...nov, vehi: e.target.value })} />
            <button className="rounded-md border italic disabled:opacity-50" disabled={busy || !nov.nazvanie.trim()}
                    style={{ ...btn, backgroundColor: burgundy, color: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)' }}
                    onClick={() => void create()}>
              {busy ? '…' : t('put.create_btn', { defaultValue: 'Начать путь' })}
            </button>
          </section>
        )}

        {puti.length === 0 && !error && (
          <p className="italic opacity-70" style={{ fontSize: '14px' }}>
            {t('put.empty', { defaultValue: 'Путей пока нет. Расскажите Адаму, к чему вы идёте, — он предложит вести это вместе.' })}
          </p>
        )}

        <ul className="space-y-3">
          {puti.map((p) => {
            const isOpen = openId === p.id
            const k = isOpen ? karta : null
            return (
              <li key={p.id} className="rounded-md border" style={{ borderColor: border, backgroundColor: cardBg }}>
                <button onClick={() => void open(p.id)} className="w-full text-left px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex-1" style={{ fontSize: '16px', color: burgundy }}>{p.nazvanie}</span>
                    {p.sfera && <span className="italic opacity-70" style={{ fontSize: '12px' }}>{sferaLabel(p.sfera)}</span>}
                    <span className="italic" style={{ fontSize: '12px', color: gold }}>{statusLabel(p.status)}</span>
                  </div>
                  <div className="italic opacity-80 mt-1 flex flex-wrap gap-x-4" style={{ fontSize: '12px' }}>
                    {p.vehi_vsego ? <span>{t('put.vehi_short', { defaultValue: 'вехи' })} {p.vehi_proideno}/{p.vehi_vsego}</span> : null}
                    {p.srok && <span>{t('put.f_srok', { defaultValue: 'срок' })} {fmtDate(p.srok)}</span>}
                    {p.analiz && <span>{t('put.struktura', { defaultValue: 'структура' })} {Math.round(p.analiz.ball * 6)}/6</span>}
                    {p.sleduyushchij_shag && <span>→ {p.sleduyushchij_shag}</span>}
                  </div>
                  {p.analiz && p.analiz.signaly.length > 0 && (
                    <div className="italic mt-1" style={{ fontSize: '12px', color: warn }}>{p.analiz.signaly.join(' · ')}</div>
                  )}
                </button>

                {isOpen && k && (
                  <div className="px-4 pb-4 pt-1 space-y-4" style={{ fontSize: '14px' }}>
                    {k.put.zachem && <p><span className="italic opacity-70">{t('put.l_zachem', { defaultValue: 'Зачем:' })} </span>{k.put.zachem}</p>}
                    {k.put.kriterij && <p><span className="italic opacity-70">{t('put.l_kriterij', { defaultValue: 'Дошли, когда:' })} </span>{k.put.kriterij}</p>}
                    <p className="italic opacity-70" style={{ fontSize: '12px' }}>
                      {t('put.l_ritm', { defaultValue: 'сверка раз в {{n}} дн, следующая {{d}}', n: k.put.ritm_dnej ?? 7, d: fmtDate(k.put.sverka_at) })}
                    </p>

                    {k.analiz.nedostayot.length > 0 && (
                      <div className="rounded-md border px-3 py-2" style={{ borderColor: border }}>
                        <p className="italic opacity-70 mb-1" style={{ fontSize: '12px' }}>{t('put.l_nedostayot', { defaultValue: 'Чтобы путь держался, не хватает:' })}</p>
                        <ul className="list-disc ml-5" style={{ fontSize: '13px' }}>{k.analiz.nedostayot.map((n) => <li key={n}>{n}</li>)}</ul>
                      </div>
                    )}

                    <div>
                      <p className="italic opacity-70 mb-1" style={{ fontSize: '12px' }}>{t('put.l_vehi', { defaultValue: 'Вехи' })}</p>
                      <ul className="space-y-1">
                        {k.vehi.map((v) => (
                          <li key={v.id} className="flex items-center gap-2">
                            <input type="checkbox" checked={v.status === 'resolved'} disabled={busy || v.status !== 'open'}
                                   onChange={() => void act(() => putItog(v.id, 'resolved'))} />
                            <span style={{ textDecoration: v.status === 'abandoned' ? 'line-through' : undefined, opacity: v.status === 'open' ? 1 : 0.7 }}>{v.nazvanie}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="flex gap-2 mt-2">
                        <input className={inputCls} style={inputStyle} value={novayaVeha}
                               placeholder={t('put.f_veha', { defaultValue: 'новая веха' })} onChange={(e) => setNovayaVeha(e.target.value)} />
                        <button className="rounded-md border italic disabled:opacity-50" style={{ ...btn, color: burgundy }} disabled={busy || !novayaVeha.trim()}
                                onClick={() => void act(async () => { await putVeha(p.id, novayaVeha.trim()); setNovayaVeha('') })}>+</button>
                      </div>
                    </div>

                    <div>
                      <p className="italic opacity-70 mb-1" style={{ fontSize: '12px' }}>{t('put.l_shag', { defaultValue: 'Следующий шаг' })}</p>
                      <p className="mb-2">{k.put.sleduyushchij_shag || '—'}</p>
                      <div className="flex gap-2">
                        <input className={inputCls} style={inputStyle} value={novyjShag}
                               placeholder={t('put.f_shag_new', { defaultValue: 'назначить новый шаг' })} onChange={(e) => setNovyjShag(e.target.value)} />
                        <button className="rounded-md border italic disabled:opacity-50" style={{ ...btn, color: burgundy }} disabled={busy || !novyjShag.trim()}
                                onClick={() => void act(async () => { await putShag(p.id, novyjShag.trim()); setNovyjShag('') })}>✓</button>
                      </div>
                    </div>

                    <div>
                      <p className="italic opacity-70 mb-1" style={{ fontSize: '12px' }}>{t('put.l_zhurnal', { defaultValue: 'Журнал пути' })}</p>
                      <div className="flex gap-2 mb-2">
                        <select className={inputCls} style={{ ...inputStyle, width: 'auto' }} value={vid} onChange={(e) => setVid(e.target.value as ZapisVid)}>
                          {VIDY.map((v) => <option key={v} value={v}>{vidLabel(v)}</option>)}
                        </select>
                        <input className={inputCls} style={inputStyle} value={novayaZapis}
                               placeholder={t('put.f_zapis', { defaultValue: 'что произошло на пути' })} onChange={(e) => setNovayaZapis(e.target.value)} />
                        <button className="rounded-md border italic disabled:opacity-50" style={{ ...btn, color: burgundy }} disabled={busy || !novayaZapis.trim()}
                                onClick={() => void act(async () => { await putZapis(p.id, novayaZapis.trim(), vid); setNovayaZapis('') })}>+</button>
                      </div>
                      <ul className="space-y-2">
                        {k.zhurnal.map((z) => (
                          <li key={z.id} className="border-l-2 pl-3" style={{ borderColor: z.avtor === 'adam' ? gold : burgundy }}>
                            <div className="italic opacity-70 flex gap-3" style={{ fontSize: '11px' }}>
                              <span>{fmtDate(z.created_at)}</span>
                              <span>{z.avtor === 'adam' ? t('put.avtor_adam', { defaultValue: 'Адам' }) : t('put.avtor_user', { defaultValue: 'вы' })}</span>
                              <span>{vidLabel(z.vid)}</span>
                              <button className="underline ml-auto" disabled={busy}
                                      onClick={() => { if (window.confirm(t('put.zabyt_confirm', { defaultValue: 'Забыть эту запись? Адам перестанет её видеть.' }))) void act(() => zapisZabyt(z.id)) }}>
                                {t('put.zabyt', { defaultValue: 'забыть' })}
                              </button>
                            </div>
                            <div style={{ fontSize: '13px' }}>{z.tekst}</div>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      <button className="rounded-md border italic" style={{ ...btn, backgroundColor: burgundy, color: isDark ? 'var(--color-umber-deep)' : 'var(--color-parchment)' }}
                              onClick={() => govoritSAdamom(t('put.prefill_sverka', { defaultValue: 'Адам, давай сверимся по пути «{{n}}».', n: p.nazvanie }))}>
                        {t('put.discuss', { defaultValue: 'Обсудить с Адамом' })}
                      </button>
                      {(p.status === 'open' || p.status === 'paused') && (
                        <>
                          <button className="rounded-md border italic disabled:opacity-50" style={{ ...btn, color: burgundy }} disabled={busy}
                                  onClick={() => void act(() => putPatch(p.id, { status: p.status === 'open' ? 'paused' : 'open' }))}>
                            {p.status === 'open' ? t('put.pause', { defaultValue: 'Пауза' }) : t('put.resume', { defaultValue: 'Возобновить' })}
                          </button>
                          <button className="rounded-md border italic disabled:opacity-50" style={{ ...btn, color: burgundy }} disabled={busy}
                                  onClick={() => { const s = window.prompt(t('put.itog_prompt', { defaultValue: 'Что получилось? (можно пусто)' })); if (s !== null) void act(() => putItog(p.id, 'resolved', s || undefined)) }}>
                            {t('put.resolved_btn', { defaultValue: 'Дошёл' })}
                          </button>
                          <button className="rounded-md border italic disabled:opacity-50" style={{ ...btn, color: warn, borderColor: warn }} disabled={busy}
                                  onClick={() => { const s = window.prompt(t('put.otpustit_prompt', { defaultValue: 'Почему отпускаем? (это тоже честный исход)' })); if (s !== null) void act(() => putItog(p.id, 'abandoned', s || undefined)) }}>
                            {t('put.abandon_btn', { defaultValue: 'Отпустить' })}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
