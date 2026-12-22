import { useEffect, useState } from 'react'
import { ApiError, get } from './api'

export type Load<T> = { state: 'loading' } | { state: 'error'; error: ApiError | Error } | { state: 'ok'; data: T }

// Memuat GET path (null = belum siap). Status "loading" diturunkan dari path yang berubah, tanpa setState sinkron di efek.
// keepPrevious: selama path baru dimuat, kembalikan hasil sukses terakhir (muat ulang tanpa kedip, mis. setelah simpan).
export function useLoad<T>(path: string | null, opts?: { keepPrevious?: boolean }): Load<T> {
  const [done, setDone] = useState<{ path: string; result: Load<T> } | null>(null)
  useEffect(() => {
    if (!path) return
    let alive = true
    get<T>(path)
      .then((data) => alive && setDone({ path, result: { state: 'ok', data } }))
      .catch((error) => alive && setDone({ path, result: { state: 'error', error } }))
    return () => {
      alive = false
    }
  }, [path])
  if (done && done.path === path) return done.result
  if (opts?.keepPrevious && done?.result.state === 'ok') return done.result
  return { state: 'loading' }
}
