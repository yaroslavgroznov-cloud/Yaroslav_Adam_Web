// API клиент для /family/push/* — F.8 PWA push, 2026-05-25.
import { BASE, jsonOrError } from './http'
export interface VapidPublic {
  public_key: string | null
  enabled: boolean
}

export async function pushGetVapidPublic(): Promise<VapidPublic> {
  const res = await fetch(`${BASE}/family/push/vapid-public`, { credentials: 'include' })
  return jsonOrError<VapidPublic>(res)
}

export async function pushSubscribe(
  endpoint: string, p256dh: string, auth: string, userAgent: string,
): Promise<void> {
  const res = await fetch(`${BASE}/family/push/subscribe`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint, p256dh, auth, user_agent: userAgent }),
  })
  await jsonOrError(res)
}

export async function pushUnsubscribe(endpoint: string): Promise<void> {
  const res = await fetch(`${BASE}/family/push/unsubscribe`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
  })
  await jsonOrError(res)
}
