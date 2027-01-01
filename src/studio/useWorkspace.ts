import { useEffect, useRef, useState } from 'react'
import { apiFetch, ApiError } from '../utils/backend'
import { blank, type Workspace } from './model'

const path = '/api/admin/studio/builder'
type Payload = { workspace: Workspace | null; revision: string }
export function useWorkspace(refresh: () => Promise<void>, roomWidth:number) {
  const [doc, set] = useState<Workspace>()
  const [error, fail] = useState('')
  const [saving, status] = useState(false)
  const [conflict, block] = useState(false)
  const [tick, retry] = useState(0)
  const history = useRef<Workspace[]>([])
  const future = useRef<Workspace[]>([])
  const state = useRef({ revision: '', dirty: false, writing: false, seq: 0 })
  function change(next: Workspace, record = true) {
    if (!record && next.boards.some((b) => b.draft && !doc?.boards.find((x) => x.id === b.id)?.draft))
      history.current = []
    if (record && doc) {history.current = [doc, ...history.current.slice(0, 24)]; future.current=[]}
    state.current.dirty = true
    state.current.seq++
    set(next)
    status(true)
  }
  function undo() {
    const prev = history.current.shift()
    if (prev && doc) {future.current=[doc,...future.current.slice(0,24)];change(prev,false)}
  }
  function redo(){const next=future.current.shift();if(next&&doc){history.current=[doc,...history.current.slice(0,24)];change(next,false)}}
  useEffect(() => {
    let active = true
    const s = state.current
    async function read() {
      if (s.dirty || s.writing || document.hidden) return
      const seq = ++s.seq
      try {
        const r = await apiFetch<Payload>(path)
        if (!active || seq !== s.seq || s.dirty) return
        fail('')
        if (r.revision !== s.revision || !doc) {
          history.current = []
          future.current = []
          s.revision = r.revision
          set(r.workspace ?? { version: 1, boards: [{...blank(),roomWidth}], reviews: {}, searches: [] })
        }
      } catch (e) {
        if (active && seq === s.seq) fail(String(e))
      }
    }
    const focus = () => {
      if (s.dirty && !s.writing) retry((t) => t + 1)
      else void read()
      void refresh()
    }
    if (!doc) void read()
    const id = setInterval(read, 12000)
    window.addEventListener('focus', focus)
    window.addEventListener('online', focus)
    function leave(e: BeforeUnloadEvent) {
      if (s.dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', leave)
    return () => {
      active = false
      clearInterval(id)
      window.removeEventListener('focus', focus)
      window.removeEventListener('online', focus)
      window.removeEventListener('beforeunload', leave)
    }
  }, [doc, refresh, tick, roomWidth])
  useEffect(() => {
    const s = state.current
    if (!doc || !s.dirty || conflict || s.writing) return
    const id = setTimeout(async () => {
      const seq = s.seq
      s.writing = true
      // Each attempt starts clean, so a repeated failure is reported again (not hidden behind the previous one).
      fail('')
      try {
        const r = await apiFetch<{ revision: string }>(path, {
          method: 'PUT',
          body: { workspace: doc, revision: s.revision },
        })
        s.revision = r.revision
        fail('')
        if (seq === s.seq) {
          s.dirty = false
          status(false)
        }
      } catch (e) {
        fail(String(e))
        if (e instanceof ApiError && e.status === 409) block(true)
      } finally {
        s.writing = false
        if (s.seq !== seq) retry((t) => t + 1)
      }
    }, 350)
    return () => clearTimeout(id)
  }, [doc, tick, conflict])
  return {
    doc,
    change,
    undo,
    canUndo: !!history.current.length,
    redo, canRedo: !!future.current.length,
    error,
    saving,
    conflict,
    retry: () => retry((t) => t + 1),
    reload: () => {
      state.current.dirty = false
      status(false)
      block(false)
      set(undefined)
      fail('')
    },
  }
}
