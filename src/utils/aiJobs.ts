import { useSyncExternalStore } from 'react'
import { apiFetch } from './backend'

/**
 * Queue of AI image jobs. It lives outside the screens, so the admin can keep
 * working (other themes, other tabs) while images are created; each job's
 * status is visible and a failed one can be run again on its own.
 */

export type JobStatus = 'queued' | 'running' | 'done' | 'failed'

export interface AiJob {
  id: string
  /** e.g. "boy:3-5:dinosaurs" */
  themeKey: string
  target: string
  label: string
  status: JobStatus
  error?: string
  request: Record<string, unknown>
  onDone: (url: string, request: Record<string, unknown>) => Promise<void>
}

const jobs = new Map<string, AiJob>()
const listeners = new Set<() => void>()
let snapshot: AiJob[] = []
const CONCURRENCY = 2

function emit() {
  snapshot = [...jobs.values()]
  listeners.forEach((l) => l())
}

function pump() {
  const running = [...jobs.values()].filter((j) => j.status === 'running').length
  const next = [...jobs.values()].filter((j) => j.status === 'queued').slice(0, Math.max(0, CONCURRENCY - running))
  for (const job of next) void run(job)
}

async function run(job: AiJob) {
  job.status = 'running'
  job.error = undefined
  emit()
  try {
    const { url } = await apiFetch<{ url: string }>('/api/admin/ai/generate', { body: job.request })
    await job.onDone(url, job.request)
    job.status = 'done'
  } catch (err) {
    job.status = 'failed'
    job.error = err instanceof Error ? err.message : 'היצירה נכשלה'
  }
  emit()
  pump()
}

export function enqueueAiJob(job: Omit<AiJob, 'id' | 'status'>) {
  const id = `${job.themeKey}|${job.target}`
  const existing = jobs.get(id)
  if (existing && (existing.status === 'queued' || existing.status === 'running')) return
  jobs.set(id, { ...job, id, status: 'queued' })
  emit()
  pump()
}

export function retryAiJob(id: string) {
  const job = jobs.get(id)
  if (!job || job.status === 'running') return
  job.status = 'queued'
  emit()
  pump()
}

export function clearFinishedJobs(themeKey: string) {
  for (const [id, job] of jobs) if (job.themeKey === themeKey && job.status === 'done') jobs.delete(id)
  emit()
}

export function useAiJobs(themeKey?: string): AiJob[] {
  const all = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshot,
  )
  return themeKey ? all.filter((j) => j.themeKey === themeKey) : all
}

/** Serializes saves per theme, so two results finishing together never overwrite each other. */
const chains = new Map<string, Promise<void>>()
export function serialize(key: string, task: () => Promise<void>): Promise<void> {
  const next = (chains.get(key) ?? Promise.resolve()).then(task, task)
  chains.set(key, next.catch(() => undefined))
  return next
}
