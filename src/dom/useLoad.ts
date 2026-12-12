// Загрузка данных экрана с тремя честными исходами: есть, пусто, не смог посмотреть.
import { useCallback, useEffect, useRef, useState } from 'react'

export interface Load<T> {
  data: T | null
  error: unknown
  loading: boolean
  reload: () => void
  set: (next: T | ((prev: T) => T)) => void
}

export function useLoad<T>(fetcher: () => Promise<T>, key: string | number = ''): Load<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const [turn, setTurn] = useState(0)
  const latest = useRef(fetcher)
  useEffect(() => { latest.current = fetcher })

  useEffect(() => {
    let alive = true
    setLoading(true)
    latest.current().then(
      (d) => { if (alive) { setData(d); setError(null); setLoading(false) } },
      (e: unknown) => {
        console.error('[dom] не загрузилось:', e)
        if (alive) { setError(e); setLoading(false) }
      },
    )
    return () => { alive = false }
  }, [key, turn])

  const reload = useCallback(() => setTurn((n) => n + 1), [])
  const set = useCallback((next: T | ((prev: T) => T)) => {
    setData((prev) => (typeof next === 'function' ? (prev === null ? prev : (next as (p: T) => T)(prev)) : next))
  }, [])
  return { data, error, loading, reload, set }
}
