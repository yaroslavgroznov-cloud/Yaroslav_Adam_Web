// Файл у сообщения. Картинка с открытым адресом — сразу превью; остальное
// открывается по подписанной ссылке, которую бэкенд выдаёт только своим.
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { filesDownloadUrl } from '../api/files'
import { ApiError, errorText } from '../api/http'
import { Icon } from '../dom/icons'
import { toast } from '../dom/toast'

export interface AttachmentInfo {
  id: number
  mime_type: string
  original_name: string
  public_url: string | null
  is_image: boolean
}

export function AttachmentChip({ attachment: a }: { attachment: AttachmentInfo }): React.ReactElement {
  const { t, i18n } = useTranslation()
  const [src, setSrc] = useState(a.public_url)
  const [busy, setBusy] = useState(false)

  async function open(): Promise<void> {
    // Вкладку открываем сразу, по щелчку: после ожидания её съел бы запрет всплывающих окон.
    const tab = a.is_image ? null : window.open('', '_blank')
    if (tab) tab.opener = null
    setBusy(true)
    try {
      const url = await filesDownloadUrl(a.id)
      if (a.is_image) setSrc(url)
      else if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch (e) {
      tab?.close()
      console.error('[files] ссылка не получена:', e)
      toast(e instanceof ApiError && e.status === 403
        ? t('attachment.access_denied')
        : errorText(e, t, i18n.language))
    } finally {
      setBusy(false)
    }
  }

  if (src && a.is_image) {
    return (
      <a href={src} target="_blank" rel="noreferrer">
        <img className="file-img" src={src} alt={a.original_name} loading="lazy" />
      </a>
    )
  }
  const body = <><Icon name={a.is_image ? 'image' : 'clip'} size={18} /><span>{busy ? t('attachment.loading') : a.original_name}</span></>
  return src
    ? <a className="file" href={src} target="_blank" rel="noreferrer" title={a.original_name}>{body}</a>
    : (
      <button
        type="button" className="file" onClick={() => void open()} disabled={busy} title={a.original_name}
        aria-label={a.is_image ? t('attachment.show_image', { name: a.original_name }) : a.original_name}
      >
        {body}
      </button>
    )
}
