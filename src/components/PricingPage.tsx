// PricingPage — цены Адама. Переписана 11.12.2026 (было: 2026-06-05, F.66.3).
//
// Что держим:
//  - цены показываются в USD + орієнтовно в локальной валюте (CurrencyPicker);
//  - тарифные кнопки открывают BuyModal, кабинеты ведут на /chat?cabinet=<slug>;
//  - «Тема» — подписка на ОДИН кабинет (29.09.2026): абстрактный slug 'topic'
//    бэкенд не продаёт (404), поэтому кнопка ведёт к списку кабинетов.
// Список кабинетов рисуется из словаря сразу; каталог API уточняет цены и
// доступность. Отказ API не прячет цены, а называется строкой.
import React, { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cabinetsPublic, type PublicCabinet } from '../api/cabinets'
import { useCurrency } from '../hooks/useCurrency'
import { useDarkMode } from '../hooks/useDarkMode'
import { useHydrated } from '../hooks/useHydrated'
import { CABINET_GROUPS, CLOSED_CABINETS } from '../public/catalog'
import type { PublicLang } from '../public/paths'
import { Shell } from '../public/Shell'
import { CURRENCIES, formatUsd } from '../utils/currency'
import type { BuyModalTarget } from './BuyModal'
import { CurrencyPicker } from './CurrencyPicker'

const BuyModal = lazy(() => import('./BuyModal').then((m) => ({ default: m.BuyModal })))

const SESSION_USD = 11.99

interface Tier {
  id: 'session' | 'topic' | 'all_access' | 'x_tier'
  key: string
  who: string
  usd: number
  perks: string[]
  kind: BuyModalTarget['kind']
  slug: string
}

const TIERS: Tier[] = [
  {
    id: 'session', key: 'session', who: 'home.who_session', usd: SESSION_USD, kind: 'topup', slug: 'session_topup',
    perks: ['tiers.session_perks_l1', 'tiers.session_perks_l2', 'tiers.session_perks_l3'],
  },
  {
    id: 'topic', key: 'topic', who: 'home.who_topic', usd: 14.99, kind: 'subscription', slug: 'topic',
    perks: ['home.step2_p', 'tiers.topic_coming_soon_note'],
  },
  {
    id: 'all_access', key: 'all', who: 'home.who_all', usd: 24.99, kind: 'subscription', slug: 'all_access',
    perks: ['tiers.all_perks_l1', 'tiers.all_perks_l2', 'tiers.all_perks_l3'],
  },
  {
    id: 'x_tier', key: 'x', who: 'tiers.x_subtitle', usd: 99, kind: 'subscription', slug: 'x_tier',
    perks: ['tiers.x_perks_l1', 'tiers.x_perks_l2', 'tiers.x_perks_l3', 'tiers.x_perks_l4', 'tiers.x_perks_l5'],
  },
]

const FAQ = ['voice', 'x_vs_all', 'video', 'payment', 'family']

export function PricingPage({ lang }: { lang: PublicLang }): React.ReactElement {
  const { t } = useTranslation()
  const hydrated = useHydrated()
  const { isDark } = useDarkMode()
  const { currency, defaultCurrency, formatLocal } = useCurrency()
  const [catalog, setCatalog] = useState<PublicCabinet[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [buy, setBuy] = useState<BuyModalTarget | null>(null)

  useEffect(() => { document.title = t('home.price_meta_title') }, [t])

  useEffect(() => {
    let cancelled = false
    cabinetsPublic()
      .then((data) => { if (!cancelled) setCatalog(data) })
      .catch((e: unknown) => {
        console.error('[pricing] каталог кабинетов не загрузился:', e)
        if (!cancelled) setFailed(true)
      })
    return () => { cancelled = true }
  }, [])

  // До гидратации личный выбор валюты неизвестен — показываем валюту языка.
  const shown = hydrated ? currency : defaultCurrency
  const local = (usd: number): string => (shown === currency ? formatLocal(usd) : '')
  const inCatalog = (slug: string): boolean => !catalog || catalog.some((c) => c.slug === slug)

  const choose = (tier: Tier): void => {
    if (tier.id === 'topic') {
      document.getElementById('cabinets')?.scrollIntoView()
      return
    }
    setBuy({
      id: tier.id, label: t(`tiers.${tier.key}_title`), hint: t(tier.who),
      amount_usd: tier.usd, kind: tier.kind, cabinet_slug: tier.slug,
    })
  }

  const cabinetRow = (slug: string, closed: boolean): React.ReactElement => {
    const live = catalog?.find((c) => c.slug === slug)
    const price = live?.price_usd_session ?? SESSION_USD
    const monthly = live?.price_usd_subscription_monthly
    return (
      <details className="cab" key={slug}>
        <summary>{t(`cabinets_catalog.${slug}.name`)}</summary>
        <div className="cab-body">
          <p>{t(`cabinets_catalog.${slug}.description`)}</p>
          {!closed && (
            <p className="cab-price">
              {t('pricing.per_session', { price: formatUsd(price) })}
              {monthly ? ` ${t('pricing.subscription_hint', { price: formatUsd(monthly) })}` : ''}
            </p>
          )}
          <a className="btn btn--quiet btn--small" href={`/chat?${closed ? 'request_cabinet' : 'cabinet'}=${slug}`}>
            {t(closed ? 'pricing.request_access' : 'pricing.open_cabinet')}
          </a>
        </div>
      </details>
    )
  }

  return (
    <Shell lang={lang} page="pricing">
      <main id="main" className="price">
        <div className="price-head">
          <h1>{t('home.price_h')}</h1>
          <p className="hero-lead">{t('home.price_lead')}</p>
          <div className="hero-actions">
            <a className="btn" href="/chat">{t('home.start_free')}</a>
            <CurrencyPicker />
          </div>
        </div>

        <ol className="tiers" aria-label={t('home.ladder_h')}>
          {TIERS.map((tier, i) => {
            const loc = local(tier.usd)
            return (
              <li key={tier.id} className={`tier tier--${tier.id}`} style={{ '--i': i } as React.CSSProperties}>
                <h2>{t(`tiers.${tier.key}_title`)}</h2>
                <p className="tier-who">{t(tier.who)}</p>
                <p className="tier-price">{t(`tiers.${tier.key}_price_launch`)}</p>
                <p className="tier-local" suppressHydrationWarning>{loc || ' '}</p>
                <ul>{tier.perks.map((p) => <li key={p}>{t(p)}</li>)}</ul>
                <button type="button" className={tier.id === 'all_access' ? 'btn' : 'btn btn--quiet'} onClick={() => choose(tier)}>
                  {t(`tiers.${tier.key}_cta`)}
                </button>
              </li>
            )
          })}
        </ol>
        <p className="pay-note">{t('home.pay_note')}</p>

        <section id="cabinets" className="cabs" aria-labelledby="cabs-h">
          <div className="sec-head">
            <h2 id="cabs-h">{t('home.cabs_h')}</h2>
            <p>{t('home.cabs_p', { price: formatUsd(SESSION_USD) })}</p>
            {failed && <p role="status">{t('pricing.load_failed')}</p>}
          </div>
          <div className="cabs-groups">
            {CABINET_GROUPS.map((g) => (
              <div key={g.titleKey}>
                <h3>{t(g.titleKey)}</h3>
                {g.slugs.filter(inCatalog).map((s) => cabinetRow(s, false))}
              </div>
            ))}
            <div>
              <h3>{t('landing.cab_group_songwriting')}</h3>
              {inCatalog('songwriting') && cabinetRow('songwriting', false)}
              <details className="cab">
                <summary>{t('pricing.songwriting_boost_title')}</summary>
                <div className="cab-body">
                  <p>{t('pricing.songwriting_boost_desc')}</p>
                  <a className="btn btn--quiet btn--small" href="/songs/new">{t('pricing.songwriting_boost_cta')}</a>
                </div>
              </details>
              <p className="cab-foot">{t('pricing.songwriting_attribution_footnote')}</p>
            </div>
            <div>
              <h3>{t('pricing.section_closed')}</h3>
              {CLOSED_CABINETS.filter(inCatalog).map((s) => cabinetRow(s, true))}
              <p className="cab-foot">{t('pricing.section_closed_hint')}</p>
            </div>
          </div>
        </section>

        <section className="faq" aria-labelledby="faq-h">
          <h2 id="faq-h">{t('pricing.faq_title')}</h2>
          <div>
            {FAQ.map((k) => (
              <details className="cab" key={k}>
                <summary>{t(`pricing.faq_q_${k}`)}</summary>
                <div className="cab-body"><p>{t(`pricing.faq_a_${k}`)}</p></div>
              </details>
            ))}
          </div>
        </section>

        <div className="price-notes">
          <p>{t('pricing.footnote')}</p>
          {shown && shown !== 'USD' && (
            <p suppressHydrationWarning>
              {t('pricing.local_rate_note', {
                currency: CURRENCIES[shown].code,
                rate: CURRENCIES[shown].rate.toLocaleString('en-US', { maximumFractionDigits: 2 }),
              })}
            </p>
          )}
          <p>
            {t('pricing.refund_link_prefix')}{' '}
            <a className="link" href={lang === 'ru' || lang === 'uk' ? '/refund' : '/refund-en'}>/refund</a>
          </p>
          <p>
            {t('pricing.house_support_note')}{' '}
            <a className="link" href="https://groznov.net/support">groznov.net/support</a>
          </p>
        </div>
      </main>

      {buy && (
        <Suspense fallback={null}>
          <BuyModal target={buy} open onClose={() => setBuy(null)} isDark={isDark} />
        </Suspense>
      )}
    </Shell>
  )
}
