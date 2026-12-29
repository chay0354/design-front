import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { getSiteTexts, saveSiteText, useSiteTexts } from './siteTexts'

/**
 * Any text the site shows, anywhere (also texts that were never set up for editing, and the admin
 * panel), can be replaced by the site agent: "find this text → show that one instead". Saved with
 * the site texts (key "ai.replacements") so it reaches every visitor at once, and undone by id.
 */
export const REPLACEMENTS_KEY = 'ai.replacements'

export interface TextReplacement {
  id: string
  find: string
  replace: string
  /** '*' for every page, otherwise a path such as "/about" or "/admin". */
  path: string
  createdAt: string
}

export function parseReplacements(raw: string | undefined): TextReplacement[] {
  try {
    const list = JSON.parse(raw || '[]')
    return Array.isArray(list) ? list.filter((r) => r && typeof r.find === 'string' && r.find.trim() && typeof r.replace === 'string' && typeof r.id === 'string') : []
  } catch {
    return []
  }
}

const current = () => parseReplacements(getSiteTexts()[REPLACEMENTS_KEY])
const save = (list: TextReplacement[]) => saveSiteText(REPLACEMENTS_KEY, list.length ? JSON.stringify(list) : '')

export async function addReplacements(items: { find: string; replace: string; path: string }[]) {
  const added = items.map((r) => ({ ...r, find: r.find.trim(), id: Math.random().toString(36).slice(2, 10), createdAt: new Date().toISOString() }))
  // A newer replacement of the same text on the same page wins.
  const keep = current().filter((r) => !added.some((a) => a.find === r.find && a.path === r.path))
  await save([...keep, ...added])
  return added.map((a) => a.id)
}
export const removeReplacements = (ids: string[]) => save(current().filter((r) => !ids.includes(r.id)))

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim()
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE'])

function applyTo(root: Node, list: TextReplacement[]) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement
    if (!parent || SKIP.has(parent.tagName) || parent.closest('[data-site-agent],[contenteditable="true"]')) continue
    const value = node.nodeValue || ''
    const flat = normalize(value)
    if (!flat) continue
    for (const r of list) {
      if (flat === r.find) {
        const lead = value.match(/^\s*/)?.[0] ?? ''
        const trail = value.match(/\s*$/)?.[0] ?? ''
        node.nodeValue = `${lead}${r.replace}${trail}`
        break
      }
      // Part of a longer text (only for distinctive phrases, so short words are never touched by accident).
      if (r.find.length >= 6 && value.includes(r.find) && !r.replace.includes(r.find)) {
        node.nodeValue = value.split(r.find).join(r.replace)
        break
      }
    }
  }
  // Placeholders of fields too.
  for (const el of Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[placeholder]'))) {
    if (el.closest('[data-site-agent]')) continue
    const hit = list.find((r) => normalize(el.placeholder) === r.find)
    if (hit) el.placeholder = hit.replace
  }
}

const forPath = (list: TextReplacement[], pathname: string) =>
  list.filter((r) => r.path === '*' || r.path === pathname || (r.path !== '/' && pathname.startsWith(`${r.path}/`)))

/** Keeps the replacements applied while pages render and change. */
export function TextReplacementsLayer() {
  const { pathname } = useLocation()
  const { saved } = useSiteTexts()
  const raw = saved[REPLACEMENTS_KEY]
  // Before the browser draws: an observer callback also runs before the next frame, so the original text is never seen.
  useLayoutEffect(() => {
    const list = forPath(parseReplacements(raw), pathname).filter((r) => r.find !== r.replace)
    if (!list.length) return
    applyTo(document.body, list)
    const observer = new MutationObserver(() => {
      applyTo(document.body, list)
      // Our own changes must not wake the observer again.
      observer.takeRecords()
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [raw, pathname])
  return null
}

/** Visible texts of a document (distinct, short enough), for the agent to choose from. */
export function visibleTexts(doc: Document, max = 400) {
  const seen = new Set<string>()
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node && seen.size < max; node = walker.nextNode()) {
    const parent = node.parentElement
    if (!parent || SKIP.has(parent.tagName) || parent.closest('[data-site-agent],[data-ai-panel],[aria-hidden="true"]')) continue
    const text = normalize(node.nodeValue || '')
    if (text.length >= 2 && text.length <= 400 && /[\p{L}]/u.test(text)) seen.add(text)
  }
  for (const el of Array.from(doc.querySelectorAll<HTMLInputElement>('[placeholder]'))) {
    const text = normalize(el.placeholder)
    if (text && seen.size < max) seen.add(text)
  }
  return [...seen]
}
