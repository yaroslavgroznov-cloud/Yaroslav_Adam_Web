// Кабинеты Адама: открытые по группам (тот же порядок, что на пороге), закрытые — по заявке.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cabinetsList, type Cabinet } from '../api/cabinets'
import { Empty, Failed, Page, Wait } from '../dom/kit'
import { go, useUrl } from '../dom/nav'
import { useLoad } from '../dom/useLoad'
import { useWho } from '../dom/useWho'
import { CABINET_GROUPS } from '../public/catalog'
import { formatUsd } from '../utils/currency'
import { RequestAccessModal } from './RequestAccessModal'

export function CabinetsPanel(): React.ReactElement {
  const { t } = useTranslation()
  const { data, error, loading, reload } = useLoad(cabinetsList)
  const who = useWho()
  const wanted = useUrl().searchParams.get('request') // заявка из письма или со страницы цен
  const [asking, setAsking] = useState<string | null>(wanted)

  const name = (c: Cabinet): string => t(`cabinets_catalog.${c.slug}.name`, { defaultValue: c.name })
  const open = (data ?? []).filter((c) => c.access_mode !== 'creator_grant')
  const grouped = new Set(CABINET_GROUPS.flatMap((g) => g.slugs))
  const groups = [
    ...CABINET_GROUPS.map((g) => ({ title: t(g.titleKey), items: g.slugs.flatMap((s) => open.filter((c) => c.slug === s)) })),
    { title: t('cabinets.others_eyebrow'), items: open.filter((c) => !grouped.has(c.slug)) },
    { title: t('cabinets.closed_eyebrow'), items: (data ?? []).filter((c) => c.access_mode === 'creator_grant') },
  ].filter((g) => g.items.length > 0)
  const asked = data?.find((c) => c.slug === asking)

  const card = (c: Cabinet): React.ReactElement => {
    const closed = c.access_mode === 'creator_grant' && !c.can_access
    const state = !c.is_active ? t('cabinets.soon')
      : closed ? t('cabinets.by_invitation')
        : c.access_mode === 'creator_grant' ? t('cabinets.family_only')
          : who?.family ? '' : `${formatUsd(c.price_usd_session)} ${t('cabinets.session')}`
    const body = (
      <>
        <b>{name(c)}</b>
        <i className="num">{state}</i>
        <span>{t(`cabinets_catalog.${c.slug}.description`, { defaultValue: c.description ?? '' })}</span>
      </>
    )
    return (
      <li key={c.slug}>
        {!c.is_active
          ? <div className="cab-item" style={{ cursor: 'default' }}>{body}</div>
          : closed
            ? <button type="button" className="cab-item" onClick={() => setAsking(c.slug)} aria-haspopup="dialog">{body}</button>
            : <a className="cab-item" href={`/cabinets/${c.slug}`}>{body}</a>}
      </li>
    )
  }

  return (
    <Page title={t('cabinets.title')} lead={t('cabinets.intro')}>
      {loading && !data && <Wait />}
      {!!error && <Failed error={error} onRetry={reload} />}
      {data?.length === 0 && <Empty title={t('archive.empty')} />}
      {groups.map((g) => (
        <section key={g.title} className="cab-group">
          <h2>{g.title}</h2>
          <ul className="cab-list">{g.items.map(card)}</ul>
        </section>
      ))}
      {asked && (
        <RequestAccessModal
          cabinetSlug={asked.slug} cabinetName={name(asked)} initialEmail={who?.email}
          onClose={() => { setAsking(null); if (wanted) go('/cabinets', { replace: true }) }}
        />
      )}
    </Page>
  )
}
