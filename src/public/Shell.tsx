// Shell — общая оболочка публичных страниц: рамка Дома, шапка, подвал.
// Цвета и размеры — в public.css; тема приходит атрибутом <html data-theme>.
import React from 'react'
import { useTranslation } from 'react-i18next'

import { FontScaleSwitch } from '../components/FontScaleSwitch'
import { PageFrame } from '../components/PageFrame'
import { useDarkMode } from '../hooks/useDarkMode'
import { useFontScale } from '../hooks/useFontScale'
import { useHydrated } from '../hooks/useHydrated'
import { STORAGE_KEY } from '../i18n'
import PRODAVEC from '../legal/prodavec.json'
import { LANG_NAMES, langTag, legalHref, PUBLIC_LANGS, publicHref, type LegalDoc, type PublicLang, type PublicPage } from './paths'

function rememberLang(lang: PublicLang): void {
  try { window.localStorage.setItem(STORAGE_KEY, lang) } catch { /* приватный режим: язык останется в адресе */ }
}

interface ShellProps {
  lang: PublicLang
  page: PublicPage | LegalDoc
  children: React.ReactNode
}

export function Shell({ lang, page, children }: ShellProps): React.ReactElement {
  const { t } = useTranslation()
  const hydrated = useHydrated()
  const { isDark: dark, setPref } = useDarkMode()
  const isDark = hydrated && dark
  const { scale, setScale } = useFontScale()
  // Документы есть на двух языках, а читает их любой гость: ссылки наружу ведут в
  // корень, где он попадёт на свой язык, и чтение оферты выбор языка не меняет.
  const doc = page === 'home' || page === 'pricing' ? null : page
  const langs: readonly PublicLang[] = doc ? ['uk', 'en'] : PUBLIC_LANGS
  const hrefIn = (l: PublicLang): string => (page === 'home' || page === 'pricing' ? publicHref(l, page) : legalHref(page, l))
  const keep = (l: PublicLang): void => { if (!doc) rememberLang(l) }
  const base = doc ? 'ru' : lang
  const home = publicHref(base, 'home')

  return (
    <div className="pub">
      <a className="pub-skip" href="#main">{t('home.skip')}</a>
      <PageFrame isDark={isDark} />

      <header className="pub-head">
        <div className="pub-brand">
          <a className="brand-home" href="https://groznov.net" aria-label={t('home.nav_house')}>
            <img src="/img/crest-160.webp" width={40} height={41} alt="" />
          </a>
          <a className="brand-conversation" href="/chat" aria-label={`${t('landing.hero_name')} — ${t('home.nav_talk')}`}>
            {t('landing.hero_name')}
          </a>
        </div>
        <nav className="pub-nav" aria-label={t('home.nav_label')}>
          <a href={`${home}#talk`}>{t('home.nav_talk')}</a>
          <a href={`${home}#topics`}>{t('home.nav_topics')}</a>
          <a href={`${home}#house`}>{t('home.nav_house')}</a>
        </nav>
        <div className="pub-tools">
          <a
            className="pub-nav-price"
            href={publicHref(base, 'pricing')}
            aria-current={page === 'pricing' ? 'page' : undefined}
          >
            {t('home.nav_tiers')}
          </a>
          <select
            className="pub-lang"
            aria-label={t('home.lang_label')}
            value={lang}
            onChange={(e) => {
              const next = e.target.value as PublicLang
              keep(next)
              window.location.assign(hrefIn(next))
            }}
          >
            {langs.map((l) => <option key={l} value={l} lang={langTag(l)}>{LANG_NAMES[l]}</option>)}
          </select>
          <button
            type="button"
            className="pub-theme"
            aria-label={isDark ? t('home.theme_to_light') : t('home.theme_to_dark')}
            onClick={() => setPref(isDark ? 'light' : 'dark')}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </header>

      {children}

      <footer className="pub-foot">
        <a href="https://www.groznov.net/" lang="ru">Создано Домом Грозновых</a>
        <div className="pub-foot-row">
          <p>
            {t('landing.footer_house')}<br />
            {t('landing.footer_birth')}
          </p>
          {/* Продавец — канон _control/prodavec/prodavec.json (Б-5), раздаёт razdat.py */}
          {/* Канон продавца — на en, uk и ru; остальным английская строка, помеченная как есть. */}
          <p className="pub-foot-seller" {...(lang in PRODAVEC.footer ? {} : { lang: 'en', dir: 'ltr' })}>
            {(PRODAVEC.footer as Record<string, string>)[lang] ?? PRODAVEC.footer.en}
          </p>
          <ul>
            <li>{t('landing.footer_terms_label')}: <a href="/terms" lang="uk">Українська</a> · <a href="/terms-en" lang="en">English</a></li>
            <li>{t('landing.footer_privacy_label')}: <a href="/privacy" lang="uk">Українська</a> · <a href="/privacy-en" lang="en">English</a></li>
            <li>{t('landing.footer_refund_label')}: <a href="/refund" lang="uk">Українська</a> · <a href="/refund-en" lang="en">English</a></li>
          </ul>
          <ul className="pub-foot-langs">
            {langs.map((l) => (
              <li key={l}>
                <a
                  href={hrefIn(l)} hrefLang={langTag(l)} lang={langTag(l)}
                  aria-current={l === lang ? 'true' : undefined}
                  onClick={() => keep(l)}
                >
                  {LANG_NAMES[l]}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <FontScaleSwitch
          value={hydrated ? scale : 'normal'}
          onChange={setScale}
          ariaLabel={t('landing.font_size')}
        />
      </footer>
    </div>
  )
}
