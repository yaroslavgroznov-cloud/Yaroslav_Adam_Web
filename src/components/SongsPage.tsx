// Мои песни. Готовые — слушать и читать; незаконченные — продолжить или отменить:
// бэкенд держит не больше двух незаконченных сразу, и без «отменить» человек застревал.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { songCancel, songsList, type Song } from '../api/cabinets'
import { errorText } from '../api/http'
import { Ask, Empty, Failed, Page, Wait } from '../dom/kit'
import { toast } from '../dom/toast'
import { useLoad } from '../dom/useLoad'
import { songStatus } from './songStatus'

export function SongsPage(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const { data, error, loading, reload, set } = useLoad(() => songsList(50, 0))
  const [dropping, setDropping] = useState<Song | null>(null)

  async function cancel(song: Song): Promise<void> {
    try {
      const next = await songCancel(song.id)
      set((prev) => prev.map((s) => (s.id === song.id ? next : s)))
    } catch (e) {
      toast(errorText(e, t, i18n.language))
    }
  }

  const facts = (s: Song): string => [
    new Date(s.created_at).toLocaleDateString(i18n.language, { year: 'numeric', month: 'long', day: 'numeric' }),
    s.style && t(`song_new.genre_${s.style === 'rock' ? 'rock_n_roll' : s.style}`, { defaultValue: s.style }),
    t(`songs.vocal_${s.with_vocal && s.vocal_gender ? s.vocal_gender : 'instrumental'}`),
    s.is_canon && t('songs.canon_badge'),
  ].filter(Boolean).join(' · ')

  return (
    <Page title={t('songs.title')} narrow>
      {loading && !data && <Wait text={t('songs.loading')} />}
      {!!error && <Failed error={error} onRetry={reload} />}
      {data?.length === 0 && (
        <Empty title={t('songs.empty_hint')}>
          <a className="btn" href="/songs/new">{t('ui.compose_song')}</a>
        </Empty>
      )}
      {!!data?.length && (
        <>
          <div className="page-tools">
            <a className="btn" href="/songs/new">{t('ui.compose_song')}</a>
            <span className="muted num">{t('songs.count', { count: data.length })}</span>
          </div>
          <div className="songs">
            {data.map((s) => {
              const st = songStatus(s.status)
              return (
                <article key={s.id} className="song">
                  <h2>{s.theme}</h2>
                  <p className="muted num">{facts(s)}</p>
                  {st.tone !== 'ok' && <p className="state" data-s={st.tone}>{t(st.key)}</p>}
                  {s.status === 'done' && (s.audio_url
                    ? <audio controls preload="none" src={s.audio_url} aria-label={t('songs.audio_label', { theme: s.theme })} />
                    : <p className="muted">{t('songs.audio_unavailable')}</p>)}
                  {s.lyrics && (
                    <details className="more">
                      <summary>{t('songs.lyrics_label')}</summary>
                      <p className="lyrics">{s.lyrics}</p>
                    </details>
                  )}
                  {st.open && (
                    <p className="form-end">
                      <a className="btn btn--quiet btn--small" href={`/songs/new?id=${s.id}`}>{t('ui.continue')}</a>
                      <button type="button" className="act" onClick={() => setDropping(s)}>{t('ui.cancel_song')}</button>
                    </p>
                  )}
                </article>
              )
            })}
          </div>
          <p className="muted" style={{ marginTop: '1.5rem' }}>{t('songs.attribution')}</p>
        </>
      )}
      {dropping && <Ask title={t('ui.cancel_song_ask')} yes={t('ui.cancel_song')} onYes={() => void cancel(dropping)} onClose={() => setDropping(null)} />}
    </Page>
  )
}
