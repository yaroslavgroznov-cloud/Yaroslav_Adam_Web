// Юридические документы: оферта, конфиденциальность, возврат — украинский и английский.
// Требование банка (09.06 и 18.06.2026): текст открыт всем. С 11.12.2026 он лежит в
// самой странице и читается без JS. Текст — public/legal/*.md, здесь только подача.
import React, { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LEGAL_TITLES, legalFile, legalHref, legalLang, type LegalDoc } from '../public/paths'
import { Shell } from '../public/Shell'

const LegalBody = lazy(() => import('./LegalBody').then((m) => ({ default: m.LegalBody })))

function LegalFetched({ doc }: { doc: LegalDoc }): React.ReactElement {
  const [md, setMd] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const uk = legalLang(doc) === 'uk'
  useEffect(() => {
    let alive = true
    fetch(legalFile(doc))
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text() })
      .then((text) => { if (alive) setMd(text) }, (e: unknown) => {
        console.error('[legal] документ не загрузился:', e)
        if (alive) setFailed(true)
      })
    return () => { alive = false }
  }, [doc])
  if (failed) return <p role="alert">{uk ? 'Документ не завантажився. Онови сторінку.' : 'The document did not load. Refresh the page.'}</p>
  const wait = <p role="status">{uk ? 'Завантажую документ…' : 'Loading the document…'}</p>
  return md === null ? wait : <Suspense fallback={wait}><LegalBody md={md} lang={legalLang(doc)} /></Suspense>
}

export function LegalPage({ doc, html }: { doc: LegalDoc; html?: string }): React.ReactElement {
  const { t } = useTranslation()
  const lang = legalLang(doc)
  useEffect(() => { document.title = LEGAL_TITLES[doc] }, [doc])
  const link = (d: LegalDoc, key: string): React.ReactElement => {
    const href = legalHref(d, lang)
    return <li><a className="link" href={href} aria-current={href === `/${doc}` ? 'page' : undefined}>{t(key)}</a></li>
  }
  return (
    <Shell lang={lang} page={doc}>
      <div className="legal">
        <ul className="legal-docs">
          {link('terms', 'landing.footer_terms_label')}
          {link('privacy', 'landing.footer_privacy_label')}
          {link('refund', 'landing.footer_refund_label')}
        </ul>
        {html === undefined
          ? <main id="main"><LegalFetched doc={doc} /></main>
          : <main id="main" dangerouslySetInnerHTML={{ __html: html }} />}
      </div>
    </Shell>
  )
}
