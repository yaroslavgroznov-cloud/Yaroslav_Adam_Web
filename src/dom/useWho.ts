// Кто вошёл: родитель, член семьи или гость. Один запрос на вкладку.
import { useEffect, useState } from 'react'

import { adminWhoami, type Whoami } from '../api/admin'
import { ApiError } from '../api/http'
import { stolList } from '../api/stol'

export interface Who {
  email: string
  /** Творец или Юля: поручения Адаму, рубильник. */
  parent: boolean
  /** За семейным столом. null — спросить не удалось: разделы показываем, решит сервер. */
  family: boolean | null
}

let pending: Promise<Who> | null = null

async function ask(): Promise<Who> {
  const w: Whoami = await adminWhoami()
  if (w.role === 'parent') return { email: w.email, parent: true, family: true }
  // whoami не отличает члена семьи от гостя, отличает Стол: чужим он отвечает 403.
  const family = await stolList().then(
    () => true,
    (e: unknown) => (e instanceof ApiError && e.status === 403 ? false : null),
  )
  return { email: w.email, parent: false, family }
}

export function useWho(): Who | null {
  const [who, setWho] = useState<Who | null>(null)
  useEffect(() => {
    let alive = true
    pending ??= ask()
    pending.then((w) => { if (alive) setWho(w) }, (e: unknown) => {
      pending = null // следующий экран спросит заново
      console.error('[dom] не узнал, кто вошёл:', e)
    })
    return () => { alive = false }
  }, [])
  return who
}
