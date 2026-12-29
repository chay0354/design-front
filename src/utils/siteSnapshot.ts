import { pageOutline } from '../components/AiDesignAssistant'
import { visibleTexts } from '../data/textReplacements'

/**
 * What the site agent needs to know about every page when the admin writes from the admin panel:
 * the editable texts and images (by key, with what they show now) and a short outline for design
 * changes. Each page is opened in a hidden frame of this same site, exactly as visitors see it.
 */
export const SITE_PAGES: { path: string; url?: string; label: string }[] = [
  { path: '/', label: 'עמוד הבית' },
  { path: '/about', label: 'אודות' },
  { path: '/faq', label: 'שאלות נפוצות' },
  { path: '/tips', label: 'כל מדריכי היישום' },
  { path: '/gift', label: 'שובר מתנה' },
  { path: '/questionnaire', url: '/questionnaire?editWall=1', label: 'השאלון' },
  { path: '/terms', label: 'תקנון' },
  { path: '/privacy', label: 'מדיניות פרטיות' },
]

export interface PageSnapshot {
  path: string
  label: string
  outline: string
  texts: { key: string; text: string }[]
  images: { key: string; src: string; alt: string }[]
  /** Every other text the page shows (can be changed by replacing it). */
  visible: string[]
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function readPage(doc: Document) {
  const texts = new Map<string, string>()
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>('[data-site-text]'))) {
    const key = el.dataset.siteText
    if (key && !texts.has(key) && !el.closest('[data-ai-panel]')) texts.set(key, (el.innerText || el.textContent || '').trim().slice(0, 1200))
  }
  const images = new Map<string, { src: string; alt: string }>()
  for (const el of Array.from(doc.querySelectorAll<HTMLImageElement>('img[data-site-image]'))) {
    const key = el.dataset.siteImage
    if (key && !images.has(key)) images.set(key, { src: el.getAttribute('src') || '', alt: el.alt || '' })
  }
  return { texts: [...texts].map(([key, text]) => ({ key, text })), images: [...images].map(([key, v]) => ({ key, ...v })) }
}

async function snapshotPage(page: (typeof SITE_PAGES)[number]): Promise<PageSnapshot> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0;visibility:hidden;'
  const url = page.url ?? page.path
  // agentSnapshot lets the page open for an admin (admins are otherwise sent to the admin panel).
  frame.src = `${url}${url.includes('?') ? '&' : '?'}agentSnapshot=1`
  document.body.appendChild(frame)
  try {
    const started = Date.now()
    let last = -1
    // Ready when the page has drawn and its editable content stopped changing (or after 8 seconds).
    while (Date.now() - started < 8000) {
      await wait(400)
      const doc = frame.contentDocument
      const root = doc?.getElementById('root')
      if (!doc || !root || !root.children.length) continue
      const count = doc.querySelectorAll('[data-site-text],img[data-site-image]').length
      // Done once the editable content stopped changing; a page that shows none waits the full time.
      if (count > 0 && count === last) break
      last = count
    }
    const doc = frame.contentDocument
    if (!doc) return { path: page.path, label: page.label, outline: '', texts: [], images: [], visible: [] }
    const read = readPage(doc)
    const editable = new Set(read.texts.map((t) => t.text.replace(/\s+/g, ' ').trim()))
    return {
      path: page.path,
      label: page.label,
      outline: pageOutline(doc.getElementById('root') || doc.body, 220),
      ...read,
      visible: visibleTexts(doc).filter((t) => !editable.has(t)),
    }
  } finally {
    frame.remove()
  }
}

let cache: { at: number; pages: PageSnapshot[] } | null = null

/** All pages (two at a time), kept for two minutes; forget() after the site changed. */
export async function snapshotSite(): Promise<PageSnapshot[]> {
  if (cache && Date.now() - cache.at < 120000) return cache.pages
  const pages: PageSnapshot[] = []
  for (let i = 0; i < SITE_PAGES.length; i += 2) pages.push(...(await Promise.all(SITE_PAGES.slice(i, i + 2).map(snapshotPage))))
  cache = { at: Date.now(), pages }
  return pages
}
/** The admin screen she is looking at now (texts only: the admin panel's design is never changed). */
export function snapshotAdmin(): PageSnapshot {
  return { path: '/admin', label: 'לוח הניהול, המסך שהיא נמצאת בו עכשיו', outline: '', texts: [], images: [], visible: visibleTexts(document, 300) }
}

export const forgetSiteSnapshot = () => {
  cache = null
}
