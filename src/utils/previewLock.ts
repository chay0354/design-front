import type { ThemePackage } from '../data/themePackages'
import type { RoomTeaser } from '../components/v11/teaser'

export type PreviewLock = {
  id: string
  token: string
  expiresAt: number
  selections: { pkg: ThemePackage; teaser: RoomTeaser }[]
}
const prefix = 'pd-preview-lock:'
export function readPreviewLock(id: string | null): PreviewLock | null {
  if (!id || !/^[a-zA-Z0-9-]{1,100}$/.test(id)) return null
  try {
    const lock = JSON.parse(sessionStorage.getItem(prefix + id) || 'null') as PreviewLock | null
    return lock?.id === id && lock.token && lock.expiresAt > Date.now() && Array.isArray(lock.selections) ? lock : null
  } catch { return null }
}
export function savePreviewLock(lock: PreviewLock) {
  sessionStorage.setItem(prefix + lock.id, JSON.stringify(lock))
}
