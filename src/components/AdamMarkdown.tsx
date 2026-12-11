// Разметка ответов Адама: таблицы, списки, код с подписью языка и «копировать».
// Сырой HTML react-markdown не исполняет — так и должно остаться.
import React from 'react'
import { useTranslation } from 'react-i18next'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { CopyTool } from '../dom/kit'

function textOf(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (React.isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children)
  return ''
}

function Code({ children }: { children?: React.ReactNode }): React.ReactElement {
  const { t } = useTranslation()
  const child = React.Children.toArray(children)[0]
  const cls = React.isValidElement(child) ? String((child.props as { className?: string }).className ?? '') : ''
  const code = textOf(children).replace(/\n$/, '')
  return (
    <div className="md-code">
      <div className="md-code-bar">
        <span>{/language-([\w+#.-]+)/.exec(cls)?.[1] ?? 'text'}</span>
        <CopyTool text={code} label={t('chat.copy_code')} withText />
      </div>
      <pre tabIndex={0}><code>{code}</code></pre>
    </div>
  )
}

const COMPONENTS: Components = {
  pre: ({ children }) => <Code>{children}</Code>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="md-table" tabIndex={0}><table>{children}</table></div>,
}
const PLUGINS = [remarkGfm]

// memo: при потоковом ответе перерисовывается только растущее сообщение, а не вся лента.
export const AdamMarkdown = React.memo(function AdamMarkdown({ text }: { text: string }): React.ReactElement {
  return <div className="adam-md" dir="auto"><ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>{text}</ReactMarkdown></div>
})
