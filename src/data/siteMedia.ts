import { Upload } from 'tus-js-client'
import { supabase } from '../lib/supabase'
import { getSiteTexts, saveSiteText, useSiteTexts } from './siteTexts'

/**
 * Files the admin uploaded through the site agent (videos, pictures, PDFs). Kept as a small library
 * with the site texts (key "ai.media") so the agent can use them later ("the video I uploaded yesterday")
 * and she can see, copy or remove them.
 */
export const MEDIA_KEY = 'ai.media'
/** Largest file the uploader accepts; the server's own limit is set in Supabase → Storage → Settings. */
export const MAX_UPLOAD_MB = 500

export type MediaKind = 'image' | 'video' | 'file'
export interface SiteMedia {
  id: string
  name: string
  url: string
  kind: MediaKind
  size: number
  createdAt: string
}

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|3gp|avi|mkv)$/i
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i
/** Some phone galleries hand over a file without a type: fall back to its name. */
export function mediaKindOf(file: { type: string; name: string }): MediaKind | null {
  if (file.type.startsWith('image/') || (!file.type && IMAGE_EXT.test(file.name))) return 'image'
  if (file.type.startsWith('video/') || (!file.type && VIDEO_EXT.test(file.name))) return 'video'
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'file'
  return null
}
export const mediaKind = (type: string): MediaKind => (type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : 'file')

const contentTypeOf = (file: File, kind: MediaKind) =>
  file.type || (kind === 'video' ? (/\.mov$/i.test(file.name) ? 'video/quicktime' : /\.webm$/i.test(file.name) ? 'video/webm' : 'video/mp4') : kind === 'file' ? 'application/pdf' : 'image/jpeg')

const BUCKET = 'package-images'
const CHUNK = 6 * 1024 * 1024

/**
 * Uploads a file to the site's storage. Big files (videos from a phone gallery are often hundreds of MB)
 * go up in 6MB pieces that resume after a dropped connection, with progress; small ones in one request.
 */
export async function uploadSiteFile(file: File, kind: MediaKind, onProgress?: (percent: number) => void, folder = 'site-media'): Promise<string> {
  const ext = (file.name.split('.').pop() || (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
  const path = `${folder}/${crypto.randomUUID()}.${ext}`
  const contentType = contentTypeOf(file, kind)
  if (file.size <= CHUNK) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { cacheControl: '3600', upsert: false, contentType })
    if (error) throw error
  } else {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new Error('צריך להתחבר מחדש')
    const base = String(import.meta.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/$/, '')
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint: `${base}/storage/v1/upload/resumable`,
        retryDelays: [0, 3000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${token}`, apikey: String(import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), 'x-upsert': 'false' },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: CHUNK,
        metadata: { bucketName: BUCKET, objectName: path, contentType, cacheControl: '3600' },
        onProgress: (sent, total) => onProgress?.(Math.round((sent / total) * 100)),
        onError: (err) => reject(err),
        onSuccess: () => resolve(),
      })
      void upload.findPreviousUploads().then((previous) => {
        if (previous.length) upload.resumeFromPreviousUpload(previous[0])
        upload.start()
      })
    })
  }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/** A plain-Hebrew reason for a failed upload. */
export function uploadErrorMessage(err: unknown): string {
  const text = String((err as { message?: string })?.message ?? err ?? '')
  if (/413|maximum allowed size|too large|exceed/i.test(text)) return 'הקובץ גדול מהמגבלה שמוגדרת בשרת. אפשר לכווץ את הסרטון, או להעלות את המגבלה ב-Supabase (Storage ← Settings)'
  if (/mime|content.?type|not supported|invalid/i.test(text)) return 'סוג הקובץ לא נתמך. אפשר תמונות, סרטונים (MP4, MOV) או PDF'
  if (/network|failed to fetch|timeout|offline/i.test(text)) return 'החיבור נקטע באמצע ההעלאה. נסו שוב, ההעלאה תמשיך מאיפה שעצרה'
  if (/jwt|auth|401|403/i.test(text)) return 'צריך להתחבר מחדש ואז להעלות שוב'
  return 'ההעלאה נכשלה, נסו שוב'
}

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
