import { useSyncExternalStore } from 'react'

/**
 * Every admin and studio upload goes through here, so one tray shows them all:
 * preview, progress, size and time, a plain reason when it fails, and a retry of that file only.
 * The caller's promise stays open until the file is up or the admin gives up, so nothing that
 * was there before is replaced by a failed upload.
 */
export interface UploadTask {
  id: string
  name: string
  size: number
  preview: string
  state: 'uploading' | 'failed' | 'done'
  percent: number
  /** Milliseconds from the start of the last attempt to its end. */
  ms: number
  error: string
}
export type Send = (onProgress: (percent: number) => void) => Promise<string>

let tasks: UploadTask[] = []
const actions = new Map<string, { retry: () => void; cancel: () => void }>()
const listeners = new Set<() => void>()
const emit = (next: UploadTask[]) => {
  tasks = next
  listeners.forEach((l) => l())
}
const patch = (id: string, value: Partial<UploadTask>) => emit(tasks.map((t) => (t.id === id ? { ...t, ...value } : t)))
const drop = (id: string) => {
  const task = tasks.find((t) => t.id === id)
  if (task?.preview) URL.revokeObjectURL(task.preview)
  actions.delete(id)
  emit(tasks.filter((t) => t.id !== id))
}

export class UploadCancelled extends Error {
  constructor() {
    super('ההעלאה בוטלה. התמונה הקודמת נשארה כפי שהייתה')
  }
}

/** Runs one upload in the tray. A file that already went up is not sent again when only the save after it failed. */
const sent = new WeakMap<File, Map<string, string>>()
export function trackUpload(file: File, folder: string, send: Send, reason: (err: unknown) => string): Promise<string> {
  const known = sent.get(file)?.get(folder)
  if (known) return Promise.resolve(known)
  const id = crypto.randomUUID()
  const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
  emit([...tasks, { id, name: file.name, size: file.size, preview, state: 'uploading', percent: 0, ms: 0, error: '' }])
  return new Promise<string>((resolve, reject) => {
    let running = false
    const attempt = async () => {
      if (running) return
      running = true
      const started = performance.now()
      patch(id, { state: 'uploading', percent: 0, error: '' })
      try {
        const url = await send((percent) => patch(id, { percent }))
        const byFolder = sent.get(file) ?? new Map<string, string>()
        sent.set(file, byFolder.set(folder, url))
        patch(id, { state: 'done', percent: 100, ms: Math.round(performance.now() - started) })
        setTimeout(() => drop(id), 6000)
        resolve(url)
      } catch (err) {
        patch(id, { state: 'failed', ms: Math.round(performance.now() - started), error: reason(err) })
      } finally {
        running = false
      }
    }
    actions.set(id, {
      retry: () => void attempt(),
      cancel: () => {
        drop(id)
        reject(new UploadCancelled())
      },
    })
    void attempt()
  })
}

export const retryUpload = (id: string) => actions.get(id)?.retry()
export const cancelUpload = (id: string) => actions.get(id)?.cancel()

export function useUploads() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => tasks,
  )
}
