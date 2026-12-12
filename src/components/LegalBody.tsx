// Текст юридического документа: markdown как есть, к нему — оглавление по разделам.
// Рисуется при сборке (boot/prerender.tsx); в браузер попадает только запасным путём.
import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const ORIGIN = 'https://adam.groznov.uk/'

export function LegalBody({ md, lang }: { md: string; lang: 'uk' | 'en' }): React.ReactElement {
  const line = md.split('\n')
  // Второй уровень до первой черты — подзаголовок документа, а не раздел.
  const start = line.indexOf('---')
  const sections = line.flatMap((l, i) => (i > start && l.startsWith('## ') ? [{ id: `s${i + 1}`, text: l.slice(3).trim() }] : []))
  return (
    <>
      <details className="legal-toc">
        <summary>{lang === 'uk' ? 'Зміст' : 'Contents'}</summary>
        <ol>{sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.text}</a></li>)}</ol>
      </details>
      <article>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h2: ({ node, children }) => <h2 id={`s${node?.position?.start.line}`}>{children}</h2>,
            table: ({ children }) => <div className="legal-table" tabIndex={0}><table>{children}</table></div>,
            a: ({ href, children }) => <a href={href?.startsWith(ORIGIN) ? href.slice(ORIGIN.length - 1) : href}>{children}</a>,
          }}
        >
          {md}
        </ReactMarkdown>
      </article>
    </>
  )
}
