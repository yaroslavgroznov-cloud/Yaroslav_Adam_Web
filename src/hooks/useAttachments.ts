// Вложения к сообщению — один порядок для чата, Стола и кабинета.
// 13.09.2026, слово Творца: файл виден у своего сообщения и после отправки.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { filesConfig, uploadFile, type FileMeta, type FilesConfig } from '../api/files'
import { errorText } from '../api/http'
import { toast } from '../dom/toast'

const MAX_TOTAL_BYTES = 30 * 1024 * 1024 // защита контекста модели
const ACCEPTS: Record<string, string> = {
  image: 'image/*',
  video: 'video/*',
  document: 'application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown',
}
const mb = (n: number): string => (n / 1024 / 1024).toFixed(0)

let config: Promise<FilesConfig> | null = null

export interface Attachments {
  enabled: boolean
  items: FileMeta[]
  uploading: boolean
  full: boolean
  /** Открыть выбор файлов. */
  pick: () => void
  add: (files: FileList | File[] | null) => Promise<void>
  remove: (id: number) => void
  /** Забрать всё, что прикреплено, и очистить поле — при отправке. */
  take: () => FileMeta[]
  restore: (files: FileMeta[]) => void
}

export function useAttachments({ max = 5, types = ['image', 'document'], allowed = true }: {
  max?: number; types?: string[]; allowed?: boolean
} = {}): Attachments {
  const { t, i18n } = useTranslation()
  const [cfg, setCfg] = useState<FilesConfig | null>(null)
  const [items, setItems] = useState<FileMeta[]>([])
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    config ??= filesConfig()
    config.then(setCfg, (e: unknown) => {
      config = null
      console.error('[files] настройки вложений не получены, скрепка скрыта:', e)
    })
  }, [])

  async function add(list: FileList | File[] | null): Promise<void> {
    if (!cfg?.enabled || !allowed || !list || uploading) return
    const incoming = Array.from(list)
    const accepted: File[] = []
    let total = items.reduce((sum, f) => sum + f.size_bytes, 0)
    for (const f of incoming) {
      if (items.length + accepted.length >= max) { toast(t('attachment.limit_reached', { n: max })); break }
      if (f.size > cfg.max_bytes) { toast(t('attachment.too_large', { mb: mb(cfg.max_bytes) })); continue }
      if (total + f.size > MAX_TOTAL_BYTES) { toast(t('attachment.total_too_large', { mb: mb(MAX_TOTAL_BYTES) })); break }
      accepted.push(f)
      total += f.size
    }
    if (accepted.length === 0) return
    setUploading(true)
    // Каждый файл сам по себе: один не дошёл — остальные остаются.
    const done = await Promise.allSettled(accepted.map(uploadFile))
    setUploading(false)
    const ok = done.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const bad = done.find((r) => r.status === 'rejected')
    if (ok.length) setItems((prev) => [...prev, ...ok])
    if (bad) {
      console.error('[files] загрузка не удалась:', bad.reason)
      toast(`${t('attachment.upload_failed')}. ${errorText(bad.reason, t, i18n.language)}`)
    }
  }

  // Поле выбора живёт вне дерева: скрепка есть и у строки ввода, и в левой колонке.
  const input = useRef<HTMLInputElement | null>(null)
  function pick(): void {
    const el = input.current ?? document.createElement('input')
    input.current = el
    el.type = 'file'
    el.multiple = true
    el.accept = types.map((k) => ACCEPTS[k]).filter(Boolean).join(',')
    el.onchange = () => { void add(el.files); el.value = '' }
    el.click()
  }

  return {
    enabled: allowed && !!cfg?.enabled,
    items,
    uploading,
    full: items.length >= max,
    pick,
    add,
    remove: (id) => setItems((prev) => prev.filter((f) => f.id !== id)),
    take: () => { setItems([]); return items },
    restore: (files) => setItems(files),
  }
}
