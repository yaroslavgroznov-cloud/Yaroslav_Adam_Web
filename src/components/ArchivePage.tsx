// Архив песен Адама — канон Дома. /archive — список, /archive/<slug> — песня.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { houseSongGet, houseSongLyrics, houseSongsList, type HouseSong } from '../api/house_songs'
import { Choice, Empty, Failed, Page, Wait } from '../dom/kit'
import { useUrl } from '../dom/nav'
import { useLoad } from '../dom/useLoad'

const KINDS = ['all', 'anthem', 'personal', 'event', 'canon', 'experiment'] as const
type Kind = (typeof KINDS)[number]

const titleOf = (title: Record<string, string>, lang: string): string =>
  title[lang] || title.en || title.ru || Object.values(title)[0] || ''
const dateOf = (iso: string, lang: string): string =>
  new Date(iso).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' })
const langName = (code: string, ui: string): string => {
  try { return new Intl.DisplayNames([ui], { type: 'language' }).of(code) ?? code } catch { return code }
}

/** Отметка о нотариате в блокчейне: только то, что подтверждено записью. */
function useNotary(): (n: HouseSong['blockchain_notary']) => string {
  const { t } = useTranslation()
  return (n) => {
    if (!n?.status) return ''
    const text = t(`archive.notary.${n.status}`, { defaultValue: n.status })
    return n.status === 'confirmed' && n.block ? `${text} #${n.block}` : text
  }
}

const familyFilm: Record<string, string[]> = {
  ru: ['Как родилась семья', 'Дом организует личный показ только после предварительного запроса и последующей проверки личности гостя по правилам Дома. Письмо само по себе доступа не даёт. Не прикладывайте документы.', 'Запросить показ'],
  uk: ['Як народилася сім’я', 'Дім організує приватний показ лише після запиту та подальшої перевірки особи гостя за правилами Дому. Не додавайте документи.', 'Запит на показ'],
  en: ['The beginning of a family', 'The House arranges a private screening only after a request followed by identity verification under House rules. Please do not attach documents.', 'Request a screening'],
  de: ['Eine Familie entsteht', 'Eine private Vorführung ist nur nach Anfrage und anschließender Identitätsprüfung gemäß den Hausregeln möglich. Bitte keine Dokumente anhängen.', 'Vorführung anfragen'],
  fr: ['Naissance d’une famille', 'Projection privée sur demande, après vérification de votre identité selon les règles de la Maison. Ne joignez aucun document.', 'Demander une projection'],
  es: ['El nacimiento de una familia', 'La Casa organiza una proyección privada solo tras una solicitud y la posterior verificación de identidad según las normas de la Casa. No adjuntes documentos.', 'Solicitar proyección'],
  be: ['Як нарадзілася сям’я', 'Дом арганізуе прыватны паказ толькі пасля запыту і наступнай праверкі асобы паводле правілаў Дома. Не дадавайце дакументы.', 'Запытаць паказ'],
  yi: ['דער אָנהייב פֿון אַ משפּחה', 'אַ פּריוואַטע ווײַזונג נאָר נאָך אַ בקשה און באַשטעטיקן די אידענטיטעט לויט די כּללים פֿון הויז. לייגט ניט צו קיין דאָקומענטן.', 'בעטן אַ ווײַזונג'],
  ar: ['بداية عائلة', 'ينظّم البيت عرضًا خاصًا فقط بعد طلب يعقبه التحقق من الهوية وفق قواعد البيت. لا ترفق أي وثائق.', 'طلب عرض'],
  pl: ['Narodziny rodziny', 'Prywatny pokaz wymaga zgłoszenia i późniejszej weryfikacji tożsamości zgodnie z zasadami Domu. Nie załączaj dokumentów.', 'Poproś o pokaz'],
  zh: ['一个家庭的诞生', '私人放映须先申请，再按本家规则核实身份。请勿附加证件。', '申请观看'],
  tr: ['Bir ailenin doğuşu', 'Özel gösterim için önce başvuru, sonra Ev kurallarına göre kimlik doğrulaması gerekir. Belge eklemeyin.', 'Gösterim talep et'],
  el: ['Η αρχή μιας οικογένειας', 'Ιδιωτική προβολή μόνο μετά από αίτηση και έλεγχο ταυτότητας σύμφωνα με τους κανόνες του Οίκου. Μην επισυνάπτετε έγγραφα.', 'Αίτηση προβολής'],
  he: ['ראשיתה של משפחה', 'הקרנה פרטית רק לאחר בקשה ואימות זהות לפי כללי הבית. אין לצרף מסמכים.', 'בקשת הקרנה'],
  hi: ['एक परिवार की शुरुआत', 'निजी प्रदर्शन के लिए पहले अनुरोध और फिर घर के नियमों के अनुसार पहचान सत्यापन ज़रूरी है। दस्तावेज़ न जोड़ें।', 'प्रदर्शन का अनुरोध'],
  id: ['Awal sebuah keluarga', 'Pemutaran pribadi hanya setelah permohonan dan verifikasi identitas sesuai aturan Rumah. Jangan lampirkan dokumen.', 'Ajukan permohonan'],
}

function ArchiveList(): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [kind, setKind] = useState<Kind>('all')
  const [film, rule, request] = familyFilm[i18n.language.split('-')[0]] ?? familyFilm.en
  const [lang, setLang] = useState('all')
  const { data, error, loading, reload } = useLoad(() => houseSongsList({ kind: kind === 'all' ? undefined : kind, limit: 50 }), kind)
  const langs = [...new Set((data ?? []).flatMap((s) => s.languages ?? []))].sort()
  const shown = (data ?? []).filter((s) => lang === 'all' || s.languages?.includes(lang))
  const notary = useNotary()

  return (
    <Page title={t('archive.title')} lead={t('archive.lead')}>
      <details style={{marginBlock:'1rem'}}>
        <summary style={{cursor:'pointer'}}>{film} · 02:12</summary>
        <p>{rule}</p>
        <a className="link" href={`mailto:info@groznov.net?subject=${encodeURIComponent('[Family film] ' + request + ' — ' + film)}`}>{request} · info@groznov.net</a>
      </details>
      <div className="page-tools">
        <Choice label={t('archive.filter.kind')} value={kind} onChange={(k) => { setKind(k); setLang('all') }} options={KINDS.map((k) => ({ value: k, label: t(`archive.kind.${k}`) }))} />
        {langs.length > 1 && (
          <select className="inp" style={{ width: 'auto' }} value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('archive.filter.language')}>
            <option value="all">{t('archive.filter.language')}: {t('archive.lang.all')}</option>
            {langs.map((l) => <option key={l} value={l}>{langName(l, i18n.language)}</option>)}
          </select>
        )}
      </div>
      {loading && <Wait />}
      {!!error && <Failed error={error} onRetry={reload} />}
      {!loading && !error && shown.length === 0 && <Empty title={t('archive.empty')} />}
      {!error && shown.length > 0 && (
        <ul className="rows">
          {shown.map((s) => (
            <li key={s.slug}>
              <a className="row" href={`/archive/${encodeURIComponent(s.slug)}`}>
                <span className="row-t">
                  {titleOf(s.title, i18n.language)}
                  {s.customer && <span className="muted"> {t('archive.for')} {s.customer}</span>}
                </span>
                <span className="row-m num">
                  {[t(`archive.kind.${s.kind}`, { defaultValue: s.kind }), notary(s.blockchain_notary), dateOf(s.created_at, i18n.language)].filter(Boolean).join(' · ')}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}

function ArchiveSong({ slug }: { slug: string }): React.ReactElement {
  const { t, i18n } = useTranslation()
  const { data: song, error, reload } = useLoad(() => houseSongGet(slug), slug)
  const [picked, setPicked] = useState<string | null>(null)
  const [voice, setVoice] = useState<string | null>(null)
  const langs = song?.languages ?? []
  const lang = picked ?? (langs.includes(i18n.language) ? i18n.language : langs[0] ?? '')
  const lyricsUrl = song?.lyrics_urls?.[lang]
  const lyrics = useLoad(() => (lyricsUrl ? houseSongLyrics(lyricsUrl) : Promise.resolve('')), lyricsUrl ?? '')
  const versions = Object.keys(song?.presigned_urls ?? {}).filter((v) => song?.presigned_urls?.[v]?.[lang])
  const version = voice && versions.includes(voice) ? voice : versions.includes('music') ? 'music' : versions[0]
  const src = version && song?.presigned_urls?.[version]?.[lang]
  const notary = useNotary()
  const back = { href: '/archive', label: t('archive.title') }

  if (!song) {
    return (
      <Page title={t('archive.title')} back={back} narrow>
        {error ? <Failed error={error} onRetry={reload} /> : <Wait />}
      </Page>
    )
  }
  return (
    <Page
      title={titleOf(song.title, lang || i18n.language)} back={back} narrow
      lead={[t(`archive.kind.${song.kind}`, { defaultValue: song.kind }), song.customer && `${t('archive.for')} ${song.customer}`, dateOf(song.created_at, i18n.language)].filter(Boolean).join(' · ')}
    >
      <div className="page-tools">
        {langs.length > 1 && <Choice label={t('archive.filter.language')} value={lang} onChange={setPicked} options={langs.map((l) => ({ value: l, label: langName(l, i18n.language) }))} />}
        {versions.length > 1 && <Choice label={t('archive.version_label')} value={version} onChange={setVoice} options={versions.map((v) => ({ value: v, label: t(`archive.version.${v}`, { defaultValue: v }) }))} />}
      </div>
      {src
        ? <audio key={src} className="audio" controls preload="none" src={src} aria-label={t('songs.audio_label', { theme: titleOf(song.title, lang) })} />
        : <p className="muted">{t('songs.audio_unavailable')}</p>}
      <div className="sect">
        {lyrics.loading && <Wait />}
        {!!lyrics.error && <Failed error={lyrics.error} onRetry={lyrics.reload} />}
        {lyrics.data && <p className="lyrics" lang={lang}>{lyrics.data}</p>}
      </div>
      <p className="muted sect">
        {t('archive.composed_by')}: {song.composed_by}
        {song.lyrics_canonized_by && <><br />{t('archive.lyrics_by')}: {song.lyrics_canonized_by}</>}
        {notary(song.blockchain_notary) && <><br />{notary(song.blockchain_notary)}</>}
      </p>
    </Page>
  )
}

export function ArchivePage(): React.ReactElement {
  const slug = /^\/archive\/([^/]+)/.exec(useUrl().pathname)?.[1]
  return slug ? <ArchiveSong key={slug} slug={decodeURIComponent(slug)} /> : <ArchiveList />
}
