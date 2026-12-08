import { getSiteTexts, saveSiteText, useSiteTexts } from './siteTexts'

/**
 * Files the admin uploaded through the site agent (videos, pictures, PDFs). Kept as a small library
 * with the site texts (key "ai.media") so the agent can use them later ("the video I uploaded yesterday")
 * and she can see, copy or remove them.
 */
export const MEDIA_KEY = 'ai.media'
/** Supabase's default per-file limit (raise it in Supabase → Storage settings for bigger videos). */
export const MAX_UPLOAD_MB = 50

export type MediaKind = 'image' | 'video' | 'file'
export interface SiteMedia {
  id: string
  name: string
  url: string
  kind: MediaKind
  size: number
  createdAt: string
}

export const mediaKind = (type: string): MediaKind => (type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : 'file')

export function parseMedia(raw: string | undefined): SiteMedia[] {
  try {
    const list = JSON.parse(raw || '[]')
    return Array.isArray(list) ? list.filter((m) => m && typeof m.url === 'string' && typeof m.id === 'string') : []
  } catch {
    return []
  }
}

const current = () => parseMedia(getSiteTexts()[MEDIA_KEY])
const save = (list: SiteMedia[]) => saveSiteText(MEDIA_KEY, list.length ? JSON.stringify(list.slice(-200)) : '')

export async function addMedia(items: Omit<SiteMedia, 'id' | 'createdAt'>[]) {
  const added = items.map((m) => ({ ...m, id: Math.random().toString(36).slice(2, 10), createdAt: new Date().toISOString() }))
  await save([...current(), ...added])
  return added
}
export const removeMedia = (id: string) => save(current().filter((m) => m.id !== id))

export function useSiteMedia() {
  const { saved } = useSiteTexts()
  return parseMedia(saved[MEDIA_KEY])
}
