import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

/** Answers already seen, shown at once when a screen is opened again and then replaced by a fresh reading. */
const seen = new Map<string, unknown>()
export const clearRemote = () => seen.clear()

/** Reads one address for the management screens, and again when the person comes back to the page. */
export function useRemote<T>(path: string | null, every = 0) {
  const [state, setState] = useState<{ path: string | null; data?: T; error: string }>({ path, data: path ? (seen.get(path) as T) : undefined, error: '' })
  const wanted = useRef(path)
  wanted.current = path
  const reload = useCallback(async () => {
    if (!path) return
    try {
      const data = await api<T>('GET', path)
      seen.set(path, data)
      if (wanted.current === path) setState({ path, data, error: '' })
    } catch (e) {
      if (wanted.current === path) setState({ path, data: seen.get(path) as T, error: (e as Error).message })
    }
  }, [path])
  useEffect(() => {
    void reload()
    const back = () => { if (document.visibilityState === 'visible') void reload() }
    document.addEventListener('visibilitychange', back)
    const timer = every ? setInterval(back, every) : undefined
    return () => { document.removeEventListener('visibilitychange', back); clearInterval(timer) }
  }, [reload, every])
  // While the address changes, the previous answer must not be shown under the new one.
  return { data: state.path === path ? state.data : path ? (seen.get(path) as T | undefined) : undefined, error: state.path === path ? state.error : '', reload }
}
