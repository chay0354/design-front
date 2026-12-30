import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, apiFetch } from '../../utils/backend'
import { rememberMix, type MixChoices } from './mix'

export type Scenario = 'existing' | 'changes' | 'new'
export type BedType = 'recommend' | 'crib' | 'transition' | 'child' | 'teen' | 'montessori' | 'single' | 'wide_single' | 'double' | 'bunk' | 'trundle' | 'loft'
export type RoomProfile = {
  geometry?: import('./Measurements').Geometry
  scenario: Scenario
  beds: { mode: 'keep' | 'suggest'; type: BedType; actual?: {width?:number|null;length?:number|null;height?:number|null;openWidth?:number|null} }[]
  wardrobe: 'keep' | 'suggest' | 'none'
  layout: 'keep' | 'change'
  length: number | null
  width: number | null
  skip: boolean
}
export type Picture = { id: string; url: string; choices: MixChoices; sample: string; at: string; current: boolean; sameRoom: boolean; assessment?: string }
export type DesignState = {
  revision: number
  choices: MixChoices
  profile: RoomProfile
  photo: { source: 'personal' | 'sample'; sample: string; url: string; width: number; height: number } | null
  missing: string
  renderAvailable?: boolean
  assessment?: {status:string; message:string}
  job: { status: 'running' | 'failed'; message?: string } | null
  result: Picture | null
  approved: Picture | null
}
type Patch = { choices?: MixChoices; profile?: RoomProfile }

const PATH = '/api/rooms/design'
const POLL_MS = 4000
const messageOf = (err: unknown, fallback: string) => (err instanceof ApiError && err.message ? err.message : fallback)
export const designUrl = (roomKey: string, packageId: string) => `${PATH}?${new URLSearchParams({ roomKey, packageId })}`

/**
 * The room's design, kept on the server. Every pick is saved at once, one request at a time, on the revision it was
 * made on; a change from another device is shown instead of being overwritten.
 */
export function useDesign(userId: string, roomKey: string, packageId: string) {
  const [state, setState] = useState<DesignState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState('')
  const server = useRef<DesignState | null>(null)
  const waiting = useRef<Patch>({})
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const alive = useRef(true)

  const accept = useCallback((next: DesignState) => {
    server.current = next
    rememberMix(userId, roomKey, packageId, { saved: next.choices, approved: next.approved ? { id: next.approved.id } : null })
    if (alive.current) setState({ ...next, ...waiting.current })
  }, [userId, roomKey, packageId])

  const load = useCallback(async () => {
    try {
      accept(await apiFetch<DesignState>(designUrl(roomKey, packageId)))
      setLoadError('')
    } catch (err) {
      if (!server.current) setLoadError(messageOf(err, 'לא הצלחנו לטעון את הבחירות. בדקו את החיבור ונסו שוב.'))
    }
  }, [accept, roomKey, packageId])
  useEffect(() => {
    alive.current = true
    void load()
    return () => {
      alive.current = false
    }
  }, [load])

  /** One change at a time. On a conflict the server's state is shown and the change is dropped, never forced. */
  const send = useCallback((path: string, body: () => Record<string, unknown> | null) => {
    const run = queue.current.then(async () => {
      const extra = body()
      if (!extra || !server.current) return true
      try {
        accept(await apiFetch<DesignState>(PATH + path, { body: { roomKey, packageId, revision: server.current.revision, ...extra } }))
        setSaveError('')
        return true
      } catch (err) {
        const details = err instanceof ApiError ? (err.details as { state?: DesignState } | undefined) : undefined
        if (details?.state) {
          waiting.current = {}
          accept(details.state)
        } else if (!path && !(err instanceof ApiError && err.status === 400)) {
          // Not saved because of the connection: it stays on the screen and goes with the next attempt.
          waiting.current = { ...extra, ...waiting.current }
        }
        setSaveError(messageOf(err, 'השינוי עוד לא נשמר. בדקו את החיבור ונסו שוב.'))
        return false
      }
    })
    queue.current = run
    return run
  }, [accept, roomKey, packageId])

  const flush = useCallback(() => send('', () => {
    const sent = waiting.current
    waiting.current = {}
    return Object.keys(sent).length ? sent : null
  }), [send])

  const change = useCallback((patch: Patch) => {
    waiting.current = { ...waiting.current, ...patch }
    setState((s) => (s ? { ...s, ...patch } : s))
    return flush()
  }, [flush])

  const setPhoto = useCallback((photo: { image?: string; sample?: string }) => send('/photo', () => photo), [send])

  const render = useCallback(async (packageImageUrl?: string) => {
    if (rendering) return
    setRendering(true)
    setRenderError('')
    try {
      if (!(await flush()) || !server.current) return
      accept(await apiFetch<DesignState>(PATH + '/render', { body: { roomKey, packageId, revision: server.current.revision, packageImageUrl } }))
    } catch (err) {
      const details = err instanceof ApiError ? (err.details as { state?: DesignState } | undefined) : undefined
      if (details?.state) accept(details.state)
      else await load()
      // A lost connection is not a failure: the picture may still be on its way, and the state says so.
      if (err instanceof ApiError || server.current?.job?.status !== 'running') setRenderError(messageOf(err, 'החיבור נותק. התמונה והבחירות נשמרו, אפשר לנסות שוב.'))
    } finally {
      setRendering(false)
    }
  }, [accept, flush, load, packageId, rendering, roomKey])

  const approve = useCallback(async (resultId: string) => {
    try {
      accept(await apiFetch<DesignState>(PATH + '/approve', { body: { roomKey, packageId, resultId } }))
      return ''
    } catch (err) {
      return messageOf(err, 'לא ניתן לשמור כרגע. נסו שוב.')
    }
  }, [accept, roomKey, packageId])

  // Leaving and coming back: a picture that is still being made is waited for here.
  const running = state?.job?.status === 'running'
  useEffect(() => {
    if (!running || rendering) return
    const timer = window.setInterval(() => void load(), POLL_MS)
    return () => window.clearInterval(timer)
  }, [running, rendering, load])

  return { state, loadError, saveError, renderError: renderError || (state?.job?.status === 'failed' ? state.job.message || '' : ''), pending: rendering || running, load, flush, change, setPhoto, render, approve }
}
