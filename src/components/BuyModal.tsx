// Оплата: TON Pay и USDT TRC20 (карты ждут проверки у провайдеров). Реквизиты и
// предупреждения — дословно: криптоплатёж не вернуть. Щелчок мимо окна его не
// закрывает, чтобы не потерять адрес и комментарий.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { paymentInitiate } from '../api/cabinets'
import { ApiError, errorText } from '../api/http'
import { CopyTool, Modal } from '../dom/kit'
import { useCurrency } from '../hooks/useCurrency'
import { formatUsd } from '../utils/currency'

export type BuyKind = 'topup' | 'subscription' | 'cabinet_session'

export interface BuyModalTarget {
  id: string
  label: string
  hint?: string
  amount_usd: number
  kind: BuyKind
  cabinet_slug?: string
  /** Обязателен для kind = cabinet_session: платёж открывает именно эту сессию. */
  cabinet_session_id?: number
}

interface Bill {
  id: number
  rows: { label: string; value: string; copy: string }[]
}

type Way = 'ton' | 'trc'

// Что вернул бэкенд в next_action — по провайдерам.
interface NextAction {
  type?: string
  wallet?: string
  amount_usd?: number
  recipient?: string
  amount_usdt?: number
  reference?: string
  payment_id?: number
}

const WAYS: { way: Way; provider: 'ton_pay' | 'crypto_trc20'; title: string; hint: string; warning: string; ask: string; how: string; critical: string; watching: string; none: string }[] = [
  {
    way: 'ton', provider: 'ton_pay', title: 'method_ton_title', hint: 'method_ton_hint', warning: 'ton_warning', ask: 'ton_request',
    how: 'ton_instructions', critical: 'ton_comment_critical', watching: 'ton_polling', none: 'ton_unavailable',
  },
  {
    way: 'trc', provider: 'crypto_trc20', title: 'method_crypto_title', hint: 'method_crypto_hint', warning: 'trc20_warning', ask: 'request_address',
    how: 'crypto_instructions', critical: 'trc20_amount_critical', watching: 'crypto_polling', none: 'crypto_unavailable',
  },
]

function billOf(way: Way, na: NextAction | null): Bill | null {
  if (!na || na.type === 'not_configured' || na.payment_id == null) return null
  if (way === 'ton') {
    if (!na.recipient || na.amount_usdt == null || !na.reference) return null
    const sum = na.amount_usdt.toFixed(2)
    return { id: na.payment_id, rows: [
      { label: 'ton_amount', value: `${sum} USDT-TON`, copy: sum },
      { label: 'ton_recipient', value: na.recipient, copy: na.recipient },
      { label: 'ton_comment', value: na.reference, copy: na.reference },
    ] }
  }
  if (!na.wallet || na.amount_usd == null) return null
  const sum = na.amount_usd.toFixed(6) // платёж узнаётся по точной сумме
  return { id: na.payment_id, rows: [
    { label: 'crypto_amount', value: `${sum} USDT`, copy: sum },
    { label: 'crypto_wallet', value: na.wallet, copy: na.wallet },
  ] }
}

export function BuyModal({ target, onClose }: { target: BuyModalTarget; onClose: () => void }): React.ReactElement {
  const { t, i18n } = useTranslation()
  const { currency, formatLocal } = useCurrency()
  const [busy, setBusy] = useState<Way | null>(null)
  const [bills, setBills] = useState<Partial<Record<Way, Bill>>>({})
  const [errors, setErrors] = useState<Partial<Record<Way, string>>>({})
  const [login, setLogin] = useState(false)
  const song = target.cabinet_slug === 'songwriting'
  const local = formatLocal(target.amount_usd)

  async function ask(w: (typeof WAYS)[number]): Promise<void> {
    setBusy(w.way)
    setErrors((e) => ({ ...e, [w.way]: undefined }))
    try {
      const res = await paymentInitiate({
        kind: target.kind,
        provider: w.provider,
        amount_usd: target.amount_usd,
        cabinet_slug: target.cabinet_slug,
        cabinet_session_id: target.cabinet_session_id,
      })
      const bill = billOf(w.way, res.next_action as NextAction | null)
      if (bill) setBills((b) => ({ ...b, [w.way]: bill }))
      else setErrors((e) => ({ ...e, [w.way]: t(`buy_modal.${w.none}`) }))
    } catch (e) {
      console.error('[buy] реквизиты не получены:', e)
      // На пороге человек ещё не вошёл: Access отвечает переадресацией (TypeError) либо 401/403.
      const inside = window.location.pathname.startsWith('/cabinets')
      if (!inside && (!(e instanceof ApiError) || e.status === 401 || e.status === 403)) setLogin(true)
      else setErrors((prev) => ({ ...prev, [w.way]: errorText(e, t, i18n.language) }))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal title={song ? t('buy_modal.songwriting_title') : target.label} onClose={onClose} wide keep>
      <div>
        {target.hint && <p className="muted">{song ? t('buy_modal.songwriting_hint') : target.hint}</p>}
        <p className="num" style={{ fontSize: '1.75rem', lineHeight: 1.3 }}>{formatUsd(target.amount_usd)}</p>
        {local && <p className="muted num">{local}</p>}
        {currency && currency !== 'USD' && <p className="muted">{t('buy_modal.rate_note')}</p>}
      </div>
      <div className="warn">
        <p><strong>{t('buy_modal.global_warning_title')}</strong></p>
        <p>{t('buy_modal.global_warning_body')}</p>
      </div>
      {login && (
        <div className="note" role="alert">
          <p>{t('buy_modal.login_required')}</p>
          <a className="btn btn--small" style={{ marginTop: '0.6rem' }} href={`/chat?return=${encodeURIComponent(window.location.pathname)}`}>{t('buy_modal.login_cta')}</a>
        </div>
      )}
      <div>
        {WAYS.map((w) => {
          const bill = bills[w.way]
          return (
            <section key={w.way} className="pay-way">
              <h3>{t(`buy_modal.${w.title}`)}{w.way === 'ton' && <small>{t('buy_modal.recommended')}</small>}</h3>
              {!bill && <p className="muted">{t(`buy_modal.${w.hint}`)}</p>}
              <p className="bad">{t(`buy_modal.${w.warning}`)}</p>
              {bill ? (
                <>
                  <p>{t(`buy_modal.${w.how}`)}</p>
                  {bill.rows.map((r) => (
                    <div key={r.label} className="copy">
                      <span>{t(`buy_modal.${r.label}`)}</span>
                      <code>{r.value}</code>
                      <CopyTool text={r.copy} label={`${t('chat.copy')}: ${t(`buy_modal.${r.label}`)}`} withText />
                    </div>
                  ))}
                  <p className="bad">{t(`buy_modal.${w.critical}`)}</p>
                  <p className="muted" role="status">{t(`buy_modal.${w.watching}`, { id: bill.id })}</p>
                </>
              ) : !login && (
                <button type="button" className="btn btn--quiet btn--small" disabled={busy !== null} onClick={() => void ask(w)}>
                  {t(`buy_modal.${busy === w.way ? 'requesting' : w.ask}`)}
                </button>
              )}
              {errors[w.way] && <p className="warn" role="alert">{errors[w.way]}</p>}
            </section>
          )
        })}
        <section className="pay-way">
          <h3>{t('buy_modal.method_card_title')}</h3>
          <p className="muted">{t('buy_modal.method_card_soon')}</p>
        </section>
      </div>
      {song && (bills.ton || bills.trc) && (
        <p className="note">{t('buy_modal.songwriting_after_pay_hint')} <a className="link" href="/songs/new">{t('ui.compose_song')}</a></p>
      )}
      <p><a className="link" href={['ru', 'uk'].includes(i18n.language) ? '/refund' : '/refund-en'} target="_blank" rel="noreferrer">{t('buy_modal.refund_link')}</a></p>
    </Modal>
  )
}
