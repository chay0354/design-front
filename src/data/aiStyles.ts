import { useSyncExternalStore } from 'react'
import { getSiteTexts, saveSiteText, useSiteTexts } from './siteTexts'

/**
 * Visual changes made with the admin's AI design assistant. Each published change is a CSS
 * block saved with the site texts (key "ai.styles"), so it reaches every visitor at once,
 * without a new release. A draft is shown only in the admin's own browser until she publishes it.
 */
export const AI_STYLES_KEY = 'ai.styles'
const ASSISTANT_FLAG = 'pd-ai-design'

export interface AiStyleChange {
  id: string
  request: string
  summary: string
  css: string
  path: string
  scope: 'page' | 'site'
  enabled: boolean
  createdAt: string
}

export function parseAiStyles(raw: string | undefined): AiStyleChange[] {
  try {
    const list = JSON.parse(raw || '[]')
    return Array.isArray(list) ? list.filter((c) => c && typeof c.css === 'string' && typeof c.id === 'string') : []
  } catch {
    return []
  }
}

export function useAiStyles(): AiStyleChange[] {
  const { saved } = useSiteTexts()
  return parseAiStyles(saved[AI_STYLES_KEY])
}

const current = () => parseAiStyles(getSiteTexts()[AI_STYLES_KEY])
const save = (list: AiStyleChange[]) => saveSiteText(AI_STYLES_KEY, list.length ? JSON.stringify(list) : '')

export async function publishAiStyle(change: Omit<AiStyleChange, 'id' | 'enabled' | 'createdAt'>) {
  const entry: AiStyleChange = { ...change, id: Math.random().toString(36).slice(2, 10), enabled: true, createdAt: new Date().toISOString() }
  await save([...current(), entry])
  return entry
}
export const setAiStyleEnabled = (id: string, enabled: boolean) => save(current().map((c) => (c.id === id ? { ...c, enabled } : c)))
export const deleteAiStyle = (id: string) => save(current().filter((c) => c.id !== id))

/** All published, switched-on changes, in order (later ones win). */
export const publishedCss = (list: AiStyleChange[]) =>
  list
    .filter((c) => c.enabled)
    .map((c) => `/* ${c.request.replace(/\*\//g, '')} */\n${c.css}`)
    .join('\n\n')

// --- the draft the admin is looking at, and whether the assistant panel is open ---
let draft = ''
let open = readFlag()
let version = 0
const listeners = new Set<() => void>()
const notify = () => {
  version += 1
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
function readFlag() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(ASSISTANT_FLAG) === '1'
  } catch {
    return false
  }
}

export function useAiDesignState() {
  useSyncExternalStore(subscribe, () => version)
  return { draft, open }
}
export function setAiDraft(css: string) {
  draft = css
  notify()
}
export function setAiAssistantOpen(on: boolean) {
  open = on
  try {
    if (on) sessionStorage.setItem(ASSISTANT_FLAG, '1')
    else sessionStorage.removeItem(ASSISTANT_FLAG)
  } catch {
    // lasts until reload
  }
  if (!on) draft = ''
  notify()
}
