// Новая песня. 11.12.2026 порядок шагов приведён к бэкенду: жанр и голос идут вместе
// с темой, текст правится ТОЛЬКО пока он черновик (не больше трёх раз), потом
// принимается и поётся. Прежний порядок — принять, выбрать жанр, переписать —
// бэкенд отклонял (409), и ни одна песня до звука не доходила.
// Номер песни живёт в адресе: страницу можно закрыть и вернуться.
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  songAccept, songGet, songRevise, songStart, songSynthesize, type Song, type SongStyle, type VocalGender,
} from '../api/cabinets'
import { ApiError, errorText, isPaywall } from '../api/http'
import { Choice, Empty, Failed, Field, Page, Paywall, Wait } from '../dom/kit'
import { go, useUrl } from '../dom/nav'

const GENRES = [
  'lyric', 'ballad', 'romance', 'bard', 'chanson', 'hymn', 'folk', 'folk_ua', 'folk_ru', 'classical',
  'jazz', 'blues', 'rock_n_roll', 'pop', 'country', 'reggae', 'disco', 'electronica', 'rap', 'metal',
] as const
type Genre = (typeof GENRES)[number]
const VOICES = ['mixed', 'female', 'male', 'instrumental'] as const
type Voice = (typeof VOICES)[number]
const LANGS = [{ value: 'ru', label: 'Русский' }, { value: 'uk', label: 'Українська' }, { value: 'en', label: 'English' }] as const
type SongLang = (typeof LANGS)[number]['value']

const MAX_REVISIONS = 3
const THEME_MIN = 5

export function SongNewPage(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const id = Number(useUrl().searchParams.get('id')) || null

  const [song, setSong] = useState<Song | null>(null)
  const [theme, setTheme] = useState('')
  const [genre, setGenre] = useState<Genre | null>(null)
  const [voice, setVoice] = useState<Voice>('mixed')
  const [lang, setLang] = useState<SongLang>(() => LANGS.find((l) => l.value === i18n.language)?.value ?? 'en')
  const [wish, setWish] = useState('')
  const [busy, setBusy] = useState<'start' | 'revise' | 'sing' | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [tries, setTries] = useState(0)

  const current = id !== null && song?.id === id ? song : null
  const waiting = current?.status === 'pending' || current?.status === 'synthesis'

  // Песня пишется на сервере минуты: спрашиваем раз в 3 с, пока ждём.
  useEffect(() => {
    if (id === null || (current && !waiting)) return
    let alive = true
    const id2 = window.setTimeout(() => {
      songGet(id).then(
        (s) => { if (alive) { setSong(s); setLoadError(null); setTries((n) => n + 1) } },
        (e: unknown) => { console.error('[song] не прочиталась:', e); if (alive) setLoadError(e) },
      )
    }, current ? 3000 : 0)
    return () => { alive = false; window.clearTimeout(id2) }
  }, [id, current, waiting, tries])

  async function act(kind: NonNullable<typeof busy>, work: () => Promise<Song>): Promise<void> {
    setBusy(kind)
    setError(null)
    try {
      const s = await work()
      setSong(s)
      if (s.id !== id) go(`/songs/new?id=${s.id}`, { replace: true })
    } catch (e) {
      console.error('[song] шаг не удался:', e)
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  const start = (): Promise<void> => act('start', () => songStart({
    theme: theme.trim(),
    language: lang,
    with_vocal: voice !== 'instrumental',
    vocal_gender: voice === 'instrumental' ? null : voice as VocalGender,
    ...(genre ? { style: (genre === 'rock_n_roll' ? 'rock' : genre) as SongStyle } : {}),
  }))

  const revise = (song_: Song, feedback: string): Promise<void> => act('revise', async () => {
    const s = await songRevise(song_.id, feedback)
    setWish('')
    return s
  })

  // Принять и сразу отдать в голос. Если обрыв случился между ними, принятый текст не теряется.
  const sing = (s: Song): Promise<void> => act('sing', async () => {
    const ready = s.status === 'lyrics_draft' ? await songAccept(s.id) : s
    setSong(ready)
    return songSynthesize(ready.id)
  })

  const step = !current ? 1 : current.status === 'done' ? 3 : current.status === 'synthesis' || current.status === 'lyrics_polished' ? 3 : 2
  const left = current ? MAX_REVISIONS - current.revise_count : 0

  const trouble = (e: unknown): React.ReactNode => {
    if (!e) return null
    if (isPaywall(e)) return <Paywall error={e} />
    const status = e instanceof ApiError ? e.status : 0
    const own = status === 409 ? 'ui.song_busy' : status === 402 ? 'ui.song_daily' : status === 422 ? 'ui.song_theme_no' : null
    const other = e instanceof ApiError ? e.detail.alternatives ?? [] : []
    return (
      <div className="warn" role="alert">
        <p>{own ? t(own) : errorText(e, t, i18n.language)}</p>
        {other.length > 0 && <ul>{other.map((a) => <li key={a}><button type="button" className="act" onClick={() => setTheme(a)}>{a}</button></li>)}</ul>}
        {status === 409 && <a className="act" href="/songs">{t('songs.title')}</a>}
      </div>
    )
  }

  return (
    <Page title={t('song_new.title')} back={{ href: '/songs', label: t('songs.title') }} narrow>
      <ol className="path-steps">
        {['step_theme', 'step_lyrics', 'step_done'].map((k, i) => (
          <li key={k} aria-current={step === i + 1 ? 'step' : undefined}>{t(`song_new.${k}`)}</li>
        ))}
      </ol>

      {id !== null && !current && (loadError
        ? <Failed error={loadError} onRetry={() => { setLoadError(null); setTries((n) => n + 1) }} />
        : <Wait />)}

      {id === null && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); void start() }}>
          <Field label={t('song_new.step_theme_hint')}>
            <textarea className="inp" rows={5} maxLength={2000} value={theme} onChange={(e) => setTheme(e.target.value)} placeholder={t('song_new.theme_placeholder')} disabled={!!busy} />
          </Field>
          <div className="field">
            <span>{t('song_new.step_genre')}</span>
            <Choice
              label={t('song_new.step_genre')} value={genre} onChange={(g) => setGenre(g === genre ? null : g)}
              options={GENRES.map((g) => ({ value: g, label: t(`song_new.genre_${g}`) }))}
            />
          </div>
          <div className="field">
            <span>{t('song_new.step_vocal')}</span>
            <Choice
              label={t('song_new.step_vocal')} value={voice} onChange={setVoice}
              options={VOICES.map((v) => ({ value: v, label: t(`songs.vocal_${v}`) }))}
            />
          </div>
          <div className="field">
            <span>{t('ui.song_language')}</span>
            <Choice label={t('ui.song_language')} value={lang} onChange={setLang} options={LANGS} />
          </div>
          {trouble(error)}
          <div className="form-end">
            <button type="submit" className="btn" disabled={!!busy || theme.trim().length < THEME_MIN}>
              {busy ? t('song_new.working') : t('ui.write_lyrics')}
            </button>
          </div>
        </form>
      )}

      {current?.status === 'pending' && <><Wait text={t('song_new.lyrics_loading')} /><p className="muted">{t('ui.song_can_leave')}</p></>}

      {(current?.status === 'lyrics_draft' || current?.status === 'lyrics_polished') && (
        <section>
          <h2>{t('song_new.step_lyrics_title')}</h2>
          <p className="lyrics" style={{ margin: '1.25rem 0 2rem' }} aria-busy={busy === 'revise'}>{current.lyrics_draft ?? current.lyrics}</p>
          <div className="form-end">
            <button type="button" className="btn" disabled={!!busy} onClick={() => void sing(current)}>
              {busy === 'sing' ? t('song_new.working') : t('ui.sing_it')}
            </button>
          </div>
          {trouble(error)}
          {current.status === 'lyrics_draft' && (left > 0 ? (
            <form className="form sect" onSubmit={(e) => { e.preventDefault(); void revise(current, wish.trim()) }}>
              <Field label={t('ui.song_wish', { n: left })}>
                <textarea className="inp" rows={3} value={wish} onChange={(e) => setWish(e.target.value)} placeholder={t('song_new.lyrics_edit_line_placeholder')} disabled={!!busy} />
              </Field>
              <div className="form-end">
                <button type="submit" className="btn btn--quiet btn--small" disabled={!!busy || !wish.trim()}>
                  {busy === 'revise' ? t('song_new.working') : t('song_new.lyrics_edit_line_submit')}
                </button>
                <button type="button" className="act" disabled={!!busy} onClick={() => void revise(current, 'Перепиши целиком — попробуй другой угол к этой теме.')}>
                  {t('song_new.lyrics_rewrite')}
                </button>
              </div>
            </form>
          ) : <p className="muted sect">{t('ui.song_no_more_edits')}</p>)}
        </section>
      )}

      {current?.status === 'synthesis' && (
        <>
          <Wait text={t('song_new.preview_loading')} />
          <p className="muted">{t('ui.song_can_leave')}</p>
          <p className="lyrics sect">{current.lyrics}</p>
        </>
      )}

      {current?.status === 'done' && (
        <section>
          <h2>{t('song_new.done_title')}</h2>
          <p className="muted" style={{ margin: '0.5rem 0 1.25rem' }}>{current.theme}</p>
          {current.audio_url
            ? <audio className="audio" controls preload="metadata" src={current.audio_url} aria-label={t('songs.audio_label', { theme: current.theme })} />
            : <p className="muted">{t('songs.audio_unavailable')}</p>}
          <p className="form-end sect">
            <a className="btn" href="/songs">{t('songs.title')}</a>
            <a className="act" href="/songs/new">{t('song_new.done_new_song')}</a>
          </p>
          <p className="lyrics sect">{current.lyrics}</p>
        </section>
      )}

      {(current?.status === 'failed' || current?.status === 'cancelled') && (
        <Empty title={t(current.status === 'failed' ? 'ui.song_failed' : 'tasks.status_cancelled')} text={current.theme}>
          <a className="btn" href="/songs/new" onClick={() => setTheme(current.theme)}>{t('ui.retry')}</a>
        </Empty>
      )}
      <p className="muted sect">{t('pricing_song.attribution_note')}</p>
    </Page>
  )
}
