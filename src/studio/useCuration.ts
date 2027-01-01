import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../utils/backend'
import { isCuration, type Curation } from './curation'

const path = '/api/admin/studio/curation'
/** The engine works on the server. This only reads where it stands, and sends the designer's decisions. */
export function useCuration(onNews?: () => void) {
  const [state, set] = useState<Curation>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const seen = useRef(-1)
  const news = useRef(onNews)
  useEffect(() => { news.current = onNews })
  const take = useCallback((next: unknown) => {
    if (!isCuration(next)) return
    // Products that were added since the last look are loaded into the open screen.
    const added = (next.run?.added ?? 0) + next.runs.length * 10000
    if (seen.current >= 0 && added !== seen.current) news.current?.()
    seen.current = added
    set(next)
  }, [])
  useEffect(() => {
    let active = true
    const read = () => { if (!document.hidden) apiFetch(path).then((r) => { if (active) take(r) }).catch(() => undefined) }
    read()
    const id = setInterval(read, 30000)
    window.addEventListener('focus', read)
    return () => { active = false; clearInterval(id); window.removeEventListener('focus', read) }
  }, [take])
  const send = useCallback(async (to: string, body: object = {}) => {
    wait(true)
    fail('')
    try {
      take(await apiFetch(path + to, { body }))
      return true
    } catch (e) {
      fail(e instanceof Error ? e.message : 'הפעולה נכשלה')
      return false
    } finally {
      wait(false)
    }
  }, [take])
  return { state, busy, error, send }
}
