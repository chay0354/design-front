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
  const running = state?.status === 'running'
  const waiting = state?.proposals.filter((p) => p.status === 'waiting' && (!state?.profile || p.dnaVersion === state.profile.version)).length ?? 0
  const needsMore = running && waiting < (state?.settings.maxCollections ?? 8) && (state?.run?.added ?? 0) < (state?.settings.maxProducts ?? 120)
  const ticking = useRef(false)
  useEffect(() => {
    let active = true
    const read = () => { if (!document.hidden) apiFetch(path).then((r) => { if (active) take(r) }).catch(() => undefined) }
    read()
    const id = setInterval(read, running ? 10000 : 30000)
    window.addEventListener('focus', read)
    return () => { active = false; clearInterval(id); window.removeEventListener('focus', read) }
  }, [take, running])
  // While the Studio tab is open and a run is active, chain server ticks automatically so collections arrive in minutes instead of waiting between cron intervals.
  useEffect(() => {
    if (!needsMore) return
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const pump = async () => {
      if (!active || document.hidden || ticking.current) return
      ticking.current = true
      let delay = 2500
      try {
        const res = await apiFetch(path + '/run', { body: {} })
        if (!active) return
        take(res)
        const tick = (res as { tick?: { skipped?: string; steps?: number } } | null)?.tick
        if (tick?.skipped || tick?.steps === 0) delay = 12000
      } catch {
        delay = 15000
      } finally {
        ticking.current = false
        if (active) timer = setTimeout(() => { void pump() }, delay)
      }
    }
    timer = setTimeout(() => { void pump() }, 1500)
    return () => { active = false; if (timer) clearTimeout(timer) }
  }, [needsMore, take])
  const send = useCallback(async (to: string, body: object = {}) => {
    const quiet = to === '/run'
    if (!quiet) wait(true)
    fail('')
    try {
      take(await apiFetch(path + to, { body }))
      return true
    } catch (e) {
      if (!quiet) fail(e instanceof Error ? e.message : 'הפעולה נכשלה')
      return false
    } finally {
      if (!quiet) wait(false)
    }
  }, [take])
  return { state, busy, error, send }
}
