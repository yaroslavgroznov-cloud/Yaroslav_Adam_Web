// Каталог моделей Адама и выбор пользователя — ТЗ-2026-12-14-03 (15.12.2026).
import { BASE, jsonOrError } from './http'

export interface ModelVKataloge {
  id: string
  imya: string
  provajder: string
  cherez: string
  yurisdikciya: string
  strana: string
  cena_otveta_usd: number
  mnozhitel: number
  hranenie: string
  hranenie_istochnik: string
  vidit_kartinki: boolean
  okno_tokenov: number
  umolchanie: boolean
  soglasie_est: boolean
}

export interface Katalog {
  modeli: ModelVKataloge[]
  vybrana: string
  yarus: string
  vybor_otkryt: boolean
  tvorets: boolean
  potracheno_edinic: number
  byudzhet_edinic: number
  politika_versiya: string
  nuzhno_soglasie_umolchaniya: boolean
  lokalno_tekst: string
}

export async function katalogModeley(): Promise<Katalog> {
  return jsonOrError<Katalog>(await fetch(`${BASE}/adam/modeli`, { credentials: 'include' }))
}

export async function vybratModel(modelId: string, soglasie: boolean): Promise<Katalog> {
  return jsonOrError<Katalog>(await fetch(`${BASE}/adam/modeli/vybor`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model_id: modelId, soglasie }),
  }))
}
