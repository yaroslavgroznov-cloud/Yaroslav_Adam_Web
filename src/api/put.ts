// API клиент для /put/* — окно «Путь» (06.12.2026, брат СС).
// Тот же сервис, что у инструментов Адама: окно показывает ровно то, что Адам помнит о пути.
const BASE = (import.meta.env.VITE_ADAM_API_BASE as string | undefined) ?? ''

export type PutStatus = 'open' | 'paused' | 'resolved' | 'abandoned'
export type ZapisVid = 'progress' | 'prepyatstvie' | 'ozarenie' | 'reshenie' | 'sverka' | 'shag'

export interface Analiz {
  ball: number
  nedostayot: string[]
  signaly: string[]
}

export interface Put {
  id: number
  kind: 'put' | 'veha'
  parent_id: number | null
  nazvanie: string
  status: PutStatus
  priority: 'low' | 'medium' | 'high'
  zachem: string | null
  kriterij: string | null
  sfera: string | null
  srok: string | null
  sleduyushchij_shag: string | null
  ritm_dnej: number | null
  sverka_at: string | null
  opened_at: string
  last_update_at: string
  resolved_at: string | null
  itog: string | null
  kto_otkryl: 'user' | 'adam'
  vehi_vsego?: number
  vehi_proideno?: number
  analiz?: Analiz
}

export interface Zapis {
  id: number
  goal_id: number
  avtor: 'user' | 'adam'
  vid: ZapisVid
  tekst: string
  created_at: string
}

export interface Kartochka {
  put: Put
  vehi: Put[]
  zhurnal: Zapis[]
  analiz: Analiz
}

export interface PutNovyj {
  nazvanie: string
  zachem?: string
  kriterij?: string
  sfera?: string
  srok?: string
  ritm_dnej?: number
  shag?: string
  vehi?: string[]
}

async function jsonOrError<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const j = await res.json()
      if (j && typeof j.detail === 'string') detail = j.detail
    } catch { /* not json */ }
    throw new Error(detail)
  }
  return (await res.json()) as T
}

function send(method: string, body?: unknown): RequestInit {
  return {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }
}

const GET: RequestInit = { credentials: 'include', headers: { Accept: 'application/json' } }

export async function putiList(zakrytye = false): Promise<Put[]> {
  const r = await fetch(`${BASE}/put${zakrytye ? '?zakrytye=true' : ''}`, GET)
  return (await jsonOrError<{ puti: Put[] }>(r)).puti
}

export async function putGet(id: number): Promise<Kartochka> {
  return jsonOrError<Kartochka>(await fetch(`${BASE}/put/${id}`, GET))
}

export async function putCreate(p: PutNovyj): Promise<Kartochka> {
  return jsonOrError<Kartochka>(await fetch(`${BASE}/put`, send('POST', p)))
}

export async function putPatch(id: number, polya: Partial<PutNovyj & { status: 'open' | 'paused' }>): Promise<Put> {
  return jsonOrError<Put>(await fetch(`${BASE}/put/${id}`, send('PATCH', polya)))
}

export async function putVeha(id: number, opisanie: string): Promise<Put> {
  return jsonOrError<Put>(await fetch(`${BASE}/put/${id}/veha`, send('POST', { opisanie })))
}

export async function putZapis(id: number, tekst: string, vid: ZapisVid = 'progress'): Promise<Zapis> {
  return jsonOrError<Zapis>(await fetch(`${BASE}/put/${id}/zapis`, send('POST', { tekst, vid })))
}

export async function putShag(id: number, shag: string): Promise<Put> {
  return jsonOrError<Put>(await fetch(`${BASE}/put/${id}/shag`, send('POST', { shag })))
}

export async function putItog(id: number, ishod: 'resolved' | 'abandoned', slovo?: string): Promise<Put> {
  return jsonOrError<Put>(await fetch(`${BASE}/put/${id}/itog`, send('POST', { ishod, slovo })))
}

export async function zapisZabyt(zapisId: number): Promise<void> {
  await jsonOrError<{ ok: boolean }>(await fetch(`${BASE}/put/zapis/${zapisId}`, send('DELETE')))
}

/** Мост «Окно → разговор»: текст ляжет в поле ввода чата Адама. */
export const PREFILL_KEY = 'adam_prefill'
export function govoritSAdamom(tekst: string): void {
  try { sessionStorage.setItem(PREFILL_KEY, tekst) } catch { /* private mode */ }
  window.location.href = '/chat'
}
