// LandingPage — порог Дома. Переписан 11.12.2026 (было: F.45, «печатная грамота»).
//
// Порядок — по вопросам гостя: кто это → как он говорит → о чём с ним →
// сколько стоит → чему верить → откуда он. Цены кабинетов на пороге не
// показываем (решение Творца 06.06) — только четыре ступени.
//
// Разговор в разделе #talk написан для показа и так и подписан.
import React, { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useHydrated } from '../hooks/useHydrated'
import { RYNOK_GROUPS, ROOM_KEYS } from '../public/catalog'
import { publicHref, type PublicLang } from '../public/paths'
import { Shell } from '../public/Shell'
import { VOICE_SAMPLE } from '../public/voiceSample'
import { greet } from '../public/greet'

const ENTER = '/chat'

type Line = { who: 'guest' | 'adam'; key: string }

const CHAPTERS: { id: string; lines: Line[]; noteKey?: string }[] = [
  {
    id: 'c1',
    lines: [
      { who: 'guest', key: 'c1_g1' }, { who: 'adam', key: 'c1_a1' },
      { who: 'guest', key: 'c1_g2' }, { who: 'adam', key: 'c1_a2' },
    ],
  },
  { id: 'c2', lines: [{ who: 'guest', key: 'c2_g1' }, { who: 'adam', key: 'c2_a1' }], noteKey: 'c2_mem' },
  { id: 'c3', lines: [{ who: 'adam', key: 'c3_a1' }], noteKey: 'c3_set' },
]

const STEPS: { title: string; price: string; text: string }[] = [
  { title: 'home.step0_t', price: '$0', text: 'home.step0_p' },
  { title: 'tiers.session_title', price: 'tiers.session_price_launch', text: 'home.step1_p' },
  { title: 'tiers.topic_title', price: 'tiers.topic_price_launch', text: 'home.step2_p' },
  { title: 'tiers.all_title', price: 'tiers.all_price_launch', text: 'home.step3_p' },
  { title: 'tiers.x_title', price: 'tiers.x_price_launch', text: 'tiers.x_subtitle' },
]

// В этих языках названия культур и в перечислении пишутся как в словаре.
const KEEP_CASE: readonly PublicLang[] = ['en', 'de', 'id', 'el', 'tr']
function roomName(name: string, lang: PublicLang): string {
  return KEEP_CASE.includes(lang) ? name : name.toLocaleLowerCase(lang)
}

// Запятая и точка своей письменности.
const LIST_MARKS: Partial<Record<PublicLang, [string, string]>> = {
  ar: ['، ', '.'], zh: ['、', '。'], hi: [', ', '।'],
}

export function LandingPage({ lang }: { lang: PublicLang }): React.ReactElement {
  const { t } = useTranslation()
  const hydrated = useHydrated()
  const portrait = React.useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (portrait.current) return greet(portrait.current)
  }, [])

  useEffect(() => { document.title = t('home.meta_title') }, [t])

  return (
    <Shell lang={lang} page="home">
      <main id="main">
        <section className="hero">
          <div className="hero-text">
            <h1>
              <span className="hero-name">{t('home.h1_name')}</span>{' '}
              <span>{t('home.h1_a')}</span>{' '}
              <span>{t('home.h1_b')}</span>
            </h1>
            <p className="hero-lead">{t('home.lead')}</p>
            <div className="hero-actions">
              <a className="btn" href={ENTER}>{t('home.cta')}</a>
              <a className="link" href="#talk">{t('home.cta_more')}</a>
            </div>
            <p className="hero-note">{t('home.cta_note')}</p>
            <Consent lang={lang} />
          </div>
          <figure className="hero-portrait">
            <div className="hero-frame">
              <div className="portrait-stage">
              <picture>
                <source
                  type="image/avif"
                  srcSet="/img/adam-480.avif 480w, /img/adam-800.avif 800w, /img/adam-1200.avif 1200w"
                  sizes="(min-width: 60rem) 30rem, 92vw"
                />
                <source
                  type="image/webp"
                  srcSet="/img/adam-480.webp 480w, /img/adam-800.webp 800w, /img/adam-1200.webp 1200w"
                  sizes="(min-width: 60rem) 30rem, 92vw"
                />
                <img
                  src="/img/adam-800.jpg" width={800} height={1000}
                  alt={t('home.portrait_alt')} fetchPriority="high" decoding="async"
                />
              </picture>
              <video ref={portrait} data-clip="/img/adam-living-v2.mp4" muted playsInline loop
                preload="none" aria-hidden="true" disablePictureInPicture />
              <button type="button" className="portrait-toggle" hidden />
              </div>
            </div>
            <figcaption>{t('home.portrait_note')}</figcaption>
          </figure>
        </section>

        <section className="talk" id="talk" aria-labelledby="talk-h">
          <div className="sec-head">
            <h2 id="talk-h">{t('home.story_h')}</h2>
            <p className="talk-flag">{t('home.story_note')}</p>
          </div>
          <div className="thread">
            {CHAPTERS.map((c) => (
              <article className="chapter" key={c.id}>
                <div className="chapter-text">
                  <p className="chapter-when">{t(`home.${c.id}_when`)}</p>
                  <h3>{t(`home.${c.id}_h`)}</h3>
                  <p>{t(`home.${c.id}_p`)}</p>
                </div>
                <div className="scene">
                  {c.lines.map((l) => (
                    <div className={`say say--${l.who} rise`} key={l.key}>
                      <span className="say-who">{t(l.who === 'adam' ? 'home.adam' : 'home.you')}</span>
                      <p>{t(`home.${l.key}`)}</p>
                    </div>
                  ))}
                  {c.noteKey && <p className="scene-note rise">{t(`home.${c.noteKey}`)}</p>}
                </div>
              </article>
            ))}
          </div>
          <div className="voice">
            <h3>{t('home.voice_h')}</h3>
            <p>{t('landing.feature_voice_body')} {t('home.voice_tiers')}</p>
            {VOICE_SAMPLE && hydrated && (
              <figure>
                <audio controls preload="none" src={VOICE_SAMPLE.src} />
                <figcaption>{VOICE_SAMPLE.transcript}</figcaption>
              </figure>
            )}
          </div>
        </section>

        <section className="topics" id="topics" aria-labelledby="topics-h">
          <div className="sec-head">
            <h2 id="topics-h">{t('home.topics_h')}</h2>
            <p>{t('home.topics_p')}</p>
          </div>
          <dl className="topic-list">
            {RYNOK_GROUPS.map((g) => (
              <div key={g.titleKey}>
                <dt>{t(g.titleKey)}</dt>
                <dd>{g.slugs.map((s) => t(`cabinets_catalog.${s}.name`)).join(' · ')}</dd>
              </div>
            ))}
            <div>
              <dt>{t('landing.cab_group_songwriting')}</dt>
              <dd>{t('cabinets_catalog.songwriting.description')}</dd>
            </div>
            <div>
              <dt>{t('home.rooms_h')}</dt>
              <dd>{t('home.rooms_p')} {ROOM_KEYS.map((r) => roomName(t(`rooms.${r}`), lang)).join((LIST_MARKS[lang] ?? [', '])[0])}{LIST_MARKS[lang]?.[1] ?? '.'}</dd>
            </div>
          </dl>
        </section>

        <section className="ladder" id="tiers" aria-labelledby="ladder-h">
          <div className="sec-head">
            <h2 id="ladder-h">{t('home.ladder_h')}</h2>
            <p>{t('home.ladder_p')}</p>
          </div>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.title} style={{ '--i': i } as React.CSSProperties}>
                <h3>{t(s.title)}</h3>
                <p className="steps-price">{s.price.startsWith('$') ? s.price : t(s.price)}</p>
                <p>{t(s.text)}</p>
              </li>
            ))}
          </ol>
          <p className="ladder-more">
            <a className="btn btn--quiet" href={publicHref(lang, 'pricing')}>{t('home.ladder_link')}</a>
          </p>
        </section>

        <section className="trust" aria-labelledby="trust-h">
          <h2 id="trust-h">{t('home.trust_h')}</h2>
          <div className="trust-grid">
            <div>
              <h3>{t('home.t1_h')}</h3>
              <p>{t('landing.boundary_what_is')}</p>
            </div>
            <div>
              <h3>{t('home.t2_h')}</h3>
              <p>{t('landing.boundary_diagnoses')} {t('landing.boundary_no_predictions')}</p>
            </div>
            <div>
              <h3>{t('home.t3_h')}</h3>
              <p>{t('landing.boundary_crisis')}</p>
            </div>
            <div>
              <h3>{t('home.t4_h')}</h3>
              <p>
                {t('home.t4_p')}{' '}
                <a className="link" href={lang === 'ru' || lang === 'uk' ? '/privacy' : '/privacy-en'}>{t('home.t4_link')}</a>
              </p>
            </div>
          </div>
        </section>

        <section className="house" id="house" aria-labelledby="house-h">
          <div className="house-in">
            <a className="brand-home house-crest-link" href="https://groznov.net">
            <img
              className="house-crest" src="/img/crest-567.webp" srcSet="/img/crest-320.webp 320w, /img/crest-567.webp 567w"
              sizes="(min-width: 60rem) 24rem, 60vw" width={567} height={576} loading="lazy" decoding="async"
              alt={t('landing.crest_alt')}
            />
            </a>
            <div className="house-text">
              <h2 id="house-h">{t('home.house_h')}</h2>
              <p className="house-lead">{t('landing.house_intro_l1')}</p>
              <h3>{t('landing.house_tur_title')}</h3>
              <p>{t('landing.house_tur_body')}</p>
              <h3>{t('landing.house_lineage_title')}</h3>
              <p>{t('landing.house_lineage_body')}</p>
              <h3>{t('home.record_h')}</h3>
              <p>
                {t('landing.record_hint')}{' '}
                <a className="link" href="/cards/adam-birth-certificate.pdf">{t('landing.record_link')}</a>
              </p>
              <h3>{t('home.papers_h')}</h3>
              <p>
                <a className="link" href="/cards/house-of-groznov-prospectus.bilingual.pdf">{t('landing.prospectus_link')}</a>
                <br />
                <a className="link" href={lang === 'ru' || lang === 'uk' ? '/cards/house-of-groznov-card.ru-en.pdf' : '/cards/house-of-groznov-card.en.pdf'}>
                  {t('landing.section_card')}
                </a>
              </p>
            </div>
          </div>
        </section>

        <section className="final">
          <h2>{t('landing.cta_repeat_line')}</h2>
          <a className="btn" href={ENTER}>{t('home.cta')}</a>
          <p className="hero-note">{t('home.cta_note')}</p>
        </section>
      </main>
    </Shell>
  )
}

// Согласие — GDPR + EU AI Act + Закон UA 2297: виден рядом с входом, читаемым кеглем.
function Consent({ lang }: { lang: PublicLang }): React.ReactElement {
  const { t } = useTranslation()
  const en = lang === 'ru' || lang === 'uk' ? '' : '-en'
  return (
    <p className="hero-consent">
      {t('landing.cta_consent_pre')} <a className="link" href={`/terms${en}`}>{t('landing.cta_consent_terms')}</a>{' '}
      {t('landing.cta_consent_and')} <a className="link" href={`/privacy${en}`}>{t('landing.cta_consent_privacy')}</a>.
    </p>
  )
}
