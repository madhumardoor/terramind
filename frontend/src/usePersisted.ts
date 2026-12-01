import { useEffect, useState } from 'react'

/**
 * Stale-while-revalidate for slow endpoints: returns the last saved value instantly
 * (from localStorage), then refreshes it in the background.
 */
export function usePersisted<T>(key: string, fetcher: () => Promise<T>) {
  const storeKey = `tm:${key}`
  const [data, setData] = useState<T | null>(() => {
    try {
      const raw = localStorage.getItem(storeKey)
      return raw ? (JSON.parse(raw) as T) : null
    } catch { return null }
  })
  const [pending, setPending] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    fetcher()
      .then(d => {
        if (!live) return
        setData(d); setFailed(false)
        try { localStorage.setItem(storeKey, JSON.stringify(d)) } catch { /* quota */ }
      })
      .catch(() => { if (live) setFailed(true) })
      .finally(() => { if (live) setPending(false) })
    return () => { live = false }
  }, [storeKey])

  return { data, pending, failed }
}
