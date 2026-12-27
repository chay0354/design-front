import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { apiFetch } from './backend'

export interface GuideVideo {
  id: string
  title: string
  description: string
  image: string
  videoUrl: string
}

export interface ApplicationGuide {
  id: string
  title: string
  subtitle: string
  summary: string
  /** Full guide text; blank lines separate paragraphs, lines starting with "- " become bullets. */
  body: string
  image?: string
  packageIds?: string[]
  walls?: string[]
  minAge?: number | null
  maxAge?: number | null
  /** Shown without a purchase that opens it (titles only). */
  locked?: boolean
  /** Masterclass-style content: opens per purchased age group. */
  ageGroups?: string[]
}

export function guideMatches(guide: ApplicationGuide, room: { packageId: string; wall?: string; ages: number[] }) {
 return (!guide.packageIds?.length || guide.packageIds.includes(room.packageId)) && (!guide.walls?.length || Boolean(room.wall && guide.walls.includes(room.wall))) && (guide.minAge == null && guide.maxAge == null || room.ages.some(age => (guide.minAge == null || age >= guide.minAge) && (guide.maxAge == null || age <= guide.maxAge)))
}

type GuidesPayload = { entitled: boolean; ageGroups: string[]; guides: ApplicationGuide[]; videos: GuideVideo[]; structured?: Record<string, unknown> }
let cache: Promise<GuidesPayload | null> | null = null
let cacheUser = ''

/**
 * Guides and their videos come from the server, which checks the purchase on every request
 * (Access rules 26.12: personal area only, no public copy of the content, no download).
 */
function loadGuides(): Promise<GuidesPayload | null> {
  return supabase.auth.getSession().then(({ data }) => {
    const uid = data.session?.user?.id || ''
    if (!uid) return null
    if (!cache || cacheUser !== uid) {
      cacheUser = uid
      cache = apiFetch<GuidesPayload>('/api/rooms/guides').catch(() => {
        cache = null
        return null
      })
    }
    return cache
  })
}

export function useGuidesPayload(): GuidesPayload | null | undefined {
  const [value, setValue] = useState<GuidesPayload | null | undefined>(undefined)
  useEffect(() => {
    let cancelled = false
    loadGuides().then((v) => !cancelled && setValue(v), () => !cancelled && setValue(null))
    return () => {
      cancelled = true
    }
  }, [])
  return value
}

/** undefined while loading, null when nothing was saved (callers then use their defaults). */
function usePart<T>(pick: (p: GuidesPayload) => T[]): T[] | null | undefined {
  const payload = useGuidesPayload()
  if (payload === undefined) return undefined
  const list = payload ? pick(payload) : []
  return list.length ? list : null
}

export const useGuideVideos = () => usePart<GuideVideo>((p) => p.videos)
export const useApplicationGuides = () => usePart<ApplicationGuide>((p) => p.guides)

/** Default toolbox guides, shown until the admin edits them. */
export const DEFAULT_APPLICATION_GUIDES: ApplicationGuide[] = [
  {
    id: 'checklist',
    title: 'צ׳ק ליסט לביצוע מדויק',
    subtitle: 'כל מה שכדאי להכין לפני שמתחילים',
    summary: 'שלבים וטיפים ליישום נקי ומדויק של צבע או חיפוי קיר דקורטיבי, בהתאם לחבילה שבחרתם.',
    body: '',
  },
  {
    id: 'corners',
    title: 'יוצרים פינות מעוצבות',
    subtitle: 'מתאימים את העיצוב לחלל שלכם',
    summary: 'איך למקם ולשלב את האלמנטים בחדר ליצירת פינות הרמוניות ונעימות.',
    body: '',
  },
  {
    id: 'center-wall',
    title: 'הקיר המרכזי',
    subtitle: 'בוחרים את מוקד העיצוב בחדר',
    summary: 'איך לבחור את הקיר הנכון לצבע, חיפוי ותמונות וליצור מוקד עיצובי בחדר.',
    body: '',
  },
]

/** YouTube / Vimeo page links become embeddable player URLs; other https links play as files. */
export function videoEmbed(url: string): { kind: 'iframe' | 'video'; src: string } | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') return { kind: 'iframe', src: `https://www.youtube.com/embed/${parsed.pathname.slice(1)}` }
    if (host.endsWith('youtube.com')) {
      const id = parsed.searchParams.get('v') || parsed.pathname.split('/').filter(Boolean).pop()
      return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` } : null
    }
    if (host.endsWith('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean).pop()
      return id ? { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` } : null
    }
    return { kind: 'video', src: url }
  } catch {
    return null
  }
}
