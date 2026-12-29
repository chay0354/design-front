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

const CACHE_KEY = 'pd-site-texts'
let texts: SiteTexts = readCache() ?? {}
/**
 * True once the saved texts are known from the server. The copy of the last visit is only a fallback for a slow or
 * missing connection: showing it first meant an older version for a moment, and then a swap.
 */
let ready = false
const WAIT_CACHED = 1500
const WAIT_FIRST = 4000
let pending: SiteTexts = {}
/** Changes the site agent suggested, shown only in the admin's browser until she publishes them. */
let agentDraft: SiteTexts = {}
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

function readCache(): SiteTexts | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CACHE_KEY) : null
    return raw ? (JSON.parse(raw) as SiteTexts) : null
  } catch {
    return null
  }
}

function writeCache(value: SiteTexts) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(value))
  } catch {
    // private mode: texts load from the server on every visit
  }
}

function readFlag() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(EDIT_FLAG) === '1'
  } catch {
    return false
  }
}

function clean(value: unknown): SiteTexts {
  const out: SiteTexts = {}
  if (value && typeof value === 'object') {
    for (const [key, text] of Object.entries(value as Record<string, unknown>)) if (typeof text === 'string') out[key] = text
  }
  return out
}

export function applySiteTexts(value: unknown) {
  texts = clean(value)
  ready = true
  writeCache(texts)
  notify()
}

async function fetchSavedTexts(): Promise<SiteTexts> {
  const { data, error } = await supabase.from('app_packages').select('data').eq('id', SITE_TEXTS_ROW_ID).maybeSingle()
  if (error) throw error
  return clean((data?.data as { texts?: unknown } | undefined)?.texts)
}

/**
 * Loads the saved texts on their own, right when the site starts — not as part of the big catalog load,
 * so a replaced image shows at once and never falls back to the built-in one when the catalog is slow.
 */
let loading: Promise<void> | null = null
export function loadSiteTexts(): Promise<void> {
  if (!ready && !loading)
    setTimeout(() => {
      if (ready) return
      ready = true
      notify()
    }, readCache() ? WAIT_CACHED : WAIT_FIRST)
  loading ??= fetchSavedTexts()
    .then((value) => applySiteTexts(value))
    .catch(() => {
      ready = true
      notify()
    })
    .finally(() => {
      loading = null
    })
  return loading
}

export const siteTextsReady = () => ready

export const getSiteTexts = () => texts
export const getPendingTexts = () => pending
export const isEditingTexts = () => editing

/** The text for a key: a pending edit, the admin's saved text, or the page's built-in text. */
export function siteText(key: string, fallback: string): string {
  if (key in agentDraft) return agentDraft[key] || fallback
  if (editing && key in pending) return pending[key] || fallback
  return texts[key] ?? fallback
}

/** Re-renders when texts, pending edits or the edit mode change. */
export function useSiteTexts() {
  useSyncExternalStore(subscribe, () => version)
  return { text: siteText, editing, pending, saved: texts, ready }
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

export const getAgentDraftTexts = () => agentDraft
/** The site agent's suggested texts and images (key → value), previewed only here. */
export function setAgentDraftTexts(value: SiteTexts) {
  agentDraft = { ...value }
  notify()
}
/** Publishes the agent's suggestion for everyone. */
export async function publishAgentDraftTexts() {
  if (!Object.keys(agentDraft).length) return
  await writeChanges(Object.fromEntries(Object.entries(agentDraft).map(([k, v]) => [k, v.trim() || null])))
  agentDraft = {}
  notify()
}

export const discardPendingTexts = () => {
  pending = {}
  notify()
}

/**
 * Writes only the given changes on top of what is saved on the server right now, so saving from a tab
 * that was opened earlier never brings back an older image or text that was changed elsewhere since.
 */
async function writeChanges(changes: Record<string, string | null>) {
  const next = await fetchSavedTexts()
  for (const [key, value] of Object.entries(changes)) {
    if (value) next[key] = value
    else delete next[key]
  }
  const { error } = await supabase.from('app_packages').upsert({
    id: SITE_TEXTS_ROW_ID,
    sort_order: 100006,
    data: { id: SITE_TEXTS_ROW_ID, name: 'טקסטים באתר', texts: next },
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  applySiteTexts(next)
}

/** Saves several values at once (null or empty puts the built-in text back). */
export async function saveSiteTextsBatch(changes: Record<string, string | null>) {
  await writeChanges(Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v && v.trim() ? v : null])))
}

/** Saves the pending edits on top of the saved texts. */
export async function savePendingTexts() {
  const changes: Record<string, string | null> = {}
  for (const [key, text] of Object.entries(pending)) changes[key] = text || null
  await writeChanges(changes)
  pending = {}
  notify()
}

/** Puts one text back to the page's built-in text. */
export async function resetSiteText(key: string) {
  await writeChanges({ [key]: null })
}

/** Saves one value directly (e.g. a social link from the admin form); empty removes it. */
export async function saveSiteText(key: string, value: string) {
  await writeChanges({ [key]: value.trim() || null })
}
