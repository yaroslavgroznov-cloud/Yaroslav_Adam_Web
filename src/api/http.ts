// Общий разбор ответов бэкенда. Раньше у каждого модуля была своя копия
// jsonOrError, и все читали `detail` только строкой. Рубежи 402/422/429 отдают
// его объектом — гость вместо «бесплатные ответы закончились» видел «HTTP 402».
export const BASE = (import.meta.env.VITE_ADAM_API_BASE as string | undefined) ?? ''

export interface ErrorDetail {
  paywall?: boolean
  limit?: number
  used?: number
  channel?: string
  code?: string
  message?: string
  message_override?: string
  censor_level?: string
  alternatives?: string[]
  /** Выбор модели (ТЗ-2026-12-14-03): nuzhno_soglasie / po_podpiske / kvota_modeli. */
  kod?: string
  provajder?: string
  strana?: string
  umolchanie?: string
}

export class ApiError extends Error {
  status: number
  detail: ErrorDetail
  constructor(status: number, raw?: unknown) {
    const detail: ErrorDetail = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as ErrorDetail : {}
    super(typeof raw === 'string' ? raw : detail.message_override ?? detail.message ?? `HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

export async function toApiError(res: Response): Promise<ApiError> {
  try {
    return new ApiError(res.status, ((await res.json()) as { detail?: unknown }).detail)
  } catch { // не JSON: ответ прокси или Cloudflare — остаётся код
    return new ApiError(res.status)
  }
}

export async function jsonOrError<T>(res: Response): Promise<T> {
  if (!res.ok) throw await toApiError(res)
  return (await res.json()) as T
}

/** Человеческий текст отказа. Код HTTP и имя класса исключения человеку не показываем;
 *  подробность бэкенда — только когда она сама на языке интерфейса. */
export function errorText(
  e: unknown, t: (key: string, opts?: Record<string, unknown>) => string, lang = '',
): string {
  if (!(e instanceof ApiError)) {
    // fetch падает TypeError и без сети, и когда Cloudflare Access увёл запрос на вход.
    return t('ui.err_network')
  }
  const { status, message, detail } = e
  if (detail.code === 'voice_fair_use') return t('ui.err_voice_rest')
  if (detail.paywall) return t(detail.channel === 'voice' ? 'ui.paywall_voice' : 'ui.paywall_body')
  if (status === 503 && message === 'frozen') return t('frozen.title')
  const known = ({
    401: 'ui.err_login', 402: 'ui.err_payment', 403: 'ui.err_access', 404: 'ui.err_not_found',
    413: 'ui.err_too_big', 422: 'ui.err_content', 429: 'ui.err_often', 504: 'ui.err_slow',
  } as Record<number, string>)[status]
  const human = /[а-яіїєґ]{3,} /i.test(message) && ['ru', 'uk'].includes(lang.slice(0, 2))
  if (human && status !== 401) return message
  return t(known ?? 'ui.err_server')
}

export const isPaywall = (e: unknown): boolean => e instanceof ApiError && e.detail.paywall === true
