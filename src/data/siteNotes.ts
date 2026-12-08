import { getSiteTexts, saveSiteText, useSiteTexts } from './siteTexts'

/**
 * Notes and briefs the admin sends the site agent to keep for later ("part 4 of 15 — save it, don't
 * start yet"). Saved as they are with the site texts (key "ai.notes") — never inside the site's code —
 * and given to the agents when she asks to act on them.
 */
export const NOTES_KEY = 'ai.notes'

export interface SiteNote {
  id: string
  title: string
  text: string
  createdAt: string
}

export function parseNotes(raw: string | undefined): SiteNote[] {
  try {
    const list = JSON.parse(raw || '[]')
    return Array.isArray(list) ? list.filter((n) => n && typeof n.text === 'string' && typeof n.id === 'string') : []
  } catch {
    return []
  }
}

const current = () => parseNotes(getSiteTexts()[NOTES_KEY])
const save = (list: SiteNote[]) => saveSiteText(NOTES_KEY, list.length ? JSON.stringify(list) : '')

export async function addNote(title: string, text: string) {
  const note = { id: Math.random().toString(36).slice(2, 10), title: title.trim() || 'הערה', text, createdAt: new Date().toISOString() }
  await save([...current(), note])
  return note
}
export const removeNote = (id: string) => save(current().filter((n) => n.id !== id))
export const clearNotes = () => save([])

export function useSiteNotes() {
  const { saved } = useSiteTexts()
  return parseNotes(saved[NOTES_KEY])
}
