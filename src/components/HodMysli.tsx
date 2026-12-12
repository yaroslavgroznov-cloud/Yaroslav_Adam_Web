// Ход мысли Адама (23.09.2026, слово Творца: цепочка видна в диалоге).
// Пока думает — раскрыт и растёт; в готовом ответе свёрнут над ним.
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dots } from '../dom/kit'
import type { HodMysliSobytie } from '../types'

export function HodMysli({ items, live = false, tokens = 0, rate = 0 }: {
  items: HodMysliSobytie[]
  live?: boolean
  tokens?: number
  rate?: number
}): React.ReactElement | null {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(live)
  const box = useRef<HTMLDivElement | null>(null)

  // Прокручиваем только своё окошко: общую ленту ведёт чат.
  useEffect(() => {
    if (live && open && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [items, live, open])

  if (items.length === 0) return null
  const steps = Math.max(...items.map((i) => i.shag || 0), 1)
  const tools = [...new Set(items.flatMap((i) => (i.type === 'tool' && i.imya ? [i.imya] : [])))]
  const facts = [
    t('hodMysli.steps', { count: steps }),
    tokens > 0 && t('hodMysli.toksCount', { n: tokens.toLocaleString(i18n.language) }),
    rate > 0 && t('hodMysli.toksPerSec', { n: rate }),
    !live && tools.length > 0 && t('hodMysli.tools', { list: tools.join(', ') }),
  ].filter(Boolean).join(' · ')

  return (
    <div className="think">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>{t(live ? 'hodMysli.live' : 'hodMysli.title')} {live && <Dots />}</span>
        <span className="num">{facts} · {t(open ? 'hodMysli.hide' : 'hodMysli.show')}</span>
      </button>
      {open && (
        <div className="think-body" ref={box} tabIndex={0} role="region" aria-label={t('hodMysli.title')}>
          {items.map((s, i) => (
            <React.Fragment key={i}>
              {steps > 1 && (i === 0 || items[i - 1].shag !== s.shag) && <p className="think-step">{t('hodMysli.step', { n: s.shag })}</p>}
              {s.type === 'reasoning' && <p>{s.text}</p>}
              {s.type === 'tool' && <p className="think-tool">{s.imya}({s.text})</p>}
              {s.type === 'tool_result' && (
                <p className={s.ok === false ? 'think-tool bad' : 'think-tool'}>
                  {s.imya}: {s.ok === false ? t('hodMysli.error') : t('hodMysli.chars', { n: Number(s.text || 0).toLocaleString(i18n.language) })}
                </p>
              )}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  )
}
