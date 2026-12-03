import { useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Texts of the general site pages that the admin changed (admin › טקסטים באתר).
 *
 * Stored as one app_packages row ("catalog:site-texts") — public read, admin write —
 * as { key: text }. A page shows its built-in text unless the row has that key.
 */
export const SITE_TEXTS_ROW_ID = 'catalog:site-texts'
const EDIT_FLAG = 'pd-edit-texts'

export type SiteTexts = Record<string, string>

let texts: SiteTexts = {}
let pending: SiteTexts = {}
let editing = readFlag()
const listeners = new Set<() => void>()
let version = 0
const notify = () => {
  version += 1
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function readFlag() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(EDIT_FLAG) === '1'
  } catch {
    return false
  }
}

export function applySiteTexts(value: unknown) {
  texts = {}
  if (value && typeof value === 'object') {
    for (const [key, text] of Object.entries(value as Record<string, unknown>)) if (typeof text === 'string') texts[key] = text
  }
  notify()
}

export const getSiteTexts = () => texts
export const getPendingTexts = () => pending
export const isEditingTexts = () => editing

/** The text for a key: a pending edit, the admin's saved text, or the page's built-in text. */
export function siteText(key: string, fallback: string): string {
  if (editing && key in pending) return pending[key] || fallback
  return texts[key] ?? fallback
}

/** Re-renders when texts, pending edits or the edit mode change. */
export function useSiteTexts() {
  useSyncExternalStore(subscribe, () => version)
  return { text: siteText, editing, pending, saved: texts }
}

export function setEditingTexts(on: boolean) {
  editing = on
  try {
    if (on) sessionStorage.setItem(EDIT_FLAG, '1')
    else sessionStorage.removeItem(EDIT_FLAG)
  } catch {
    // edit mode lasts until reload
  }
  if (!on) pending = {}
  notify()
}

/** An edit waiting to be saved; an empty text (or the built-in one) means "back to the built-in text". */
export function setPendingText(key: string, text: string, fallback: string) {
  const clean = text.replace(/ /g, ' ').trim()
  pending = { ...pending, [key]: clean === fallback.trim() ? '' : clean }
  notify()
}

export const discardPendingTexts = () => {
  pending = {}
  notify()
}

async function writeTexts(next: SiteTexts) {
  const { error } = await supabase.from('app_packages').upsert({
    id: SITE_TEXTS_ROW_ID,
    sort_order: 100006,
    data: { id: SITE_TEXTS_ROW_ID, name: 'טקסטים באתר', texts: next },
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  texts = next
  notify()
}

/** Saves the pending edits on top of the saved texts. */
export async function savePendingTexts() {
  const next = { ...texts }
  for (const [key, text] of Object.entries(pending)) {
    if (text) next[key] = text
    else delete next[key]
  }
  await writeTexts(next)
  pending = {}
  notify()
}

/** Puts one text back to the page's built-in text. */
export async function resetSiteText(key: string) {
  const next = { ...texts }
  delete next[key]
  await writeTexts(next)
}

/** Saves one value directly (e.g. a social link from the admin form); empty removes it. */
export async function saveSiteText(key: string, value: string) {
  const next = { ...texts }
  if (value.trim()) next[key] = value.trim()
  else delete next[key]
  await writeTexts(next)
}
