import { apiFetch } from './backend'

/**
 * Visitor ids, cookie consent, influencer referral attribution and questionnaire
 * funnel events. Storage access is wrapped because it can throw in private
 * windows; tracking must never break the site.
 */

const CONSENT_KEY = 'pd_cookie_consent'
const VISITOR_KEY = 'pd_visitor_id'
const REFERRAL_KEY = 'pd_referral'
const PENDING_REFERRAL_KEY = 'pd_pending_referral'
const QUESTIONNAIRE_SESSION_KEY = 'pd_questionnaire_session'
export const REFERRAL_DAYS = 30

export type Consent = 'accepted' | 'declined' | null

function read(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(storage: Storage | undefined, key: string, value: string | null) {
  try {
    if (value === null) storage?.removeItem(key)
    else storage?.setItem(key, value)
  } catch {
    // storage unavailable — ignore
  }
}

const local = () => (typeof window === 'undefined' ? undefined : window.localStorage)
const session = () => (typeof window === 'undefined' ? undefined : window.sessionStorage)

function newId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

export function getConsent(): Consent {
  const value = read(local(), CONSENT_KEY)
  return value === 'accepted' || value === 'declined' ? value : null
}

export function getVisitorId(): string {
  let id = read(local(), VISITOR_KEY) || read(session(), VISITOR_KEY)
  if (!id) {
    id = newId()
    write(getConsent() === 'accepted' ? local() : session(), VISITOR_KEY, id)
  }
  return id
}

interface StoredReferral {
  ref: string
  visitorId: string
  at: number
}

async function recordReferral(ref: string, path: string) {
  const visitorId = getVisitorId()
  write(local(), VISITOR_KEY, visitorId)
  const stored: StoredReferral = { ref, visitorId, at: Date.now() }
  write(local(), REFERRAL_KEY, JSON.stringify(stored))
  try {
    await apiFetch('/api/referrals/visit', { body: { ref, visitorId, path }, auth: false })
  } catch {
    // attribution is best effort
  }
}

/** Call once on page load: picks up ?ref= and keeps it for 30 days if the visitor consents. */
export function captureReferralFromUrl() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const ref = url.searchParams.get('ref')?.trim().toLowerCase()
  if (!ref || !/^[a-z0-9-]{1,40}$/.test(ref)) return

  url.searchParams.delete('ref')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)

  const consent = getConsent()
  if (consent === 'accepted') void recordReferral(ref, url.pathname)
  else if (consent === null) write(session(), PENDING_REFERRAL_KEY, JSON.stringify({ ref, path: url.pathname }))
}

export function setConsent(value: 'accepted' | 'declined') {
  write(local(), CONSENT_KEY, value)
  if (value === 'accepted') {
    write(local(), VISITOR_KEY, getVisitorId())
    const pending = read(session(), PENDING_REFERRAL_KEY)
    write(session(), PENDING_REFERRAL_KEY, null)
    if (pending) {
      try {
        const { ref, path } = JSON.parse(pending) as { ref: string; path: string }
        void recordReferral(ref, path)
      } catch {
        // ignore malformed pending referral
      }
    }
  } else {
    write(local(), REFERRAL_KEY, null)
    write(local(), VISITOR_KEY, null)
  }
}

/** The referral to send with an order, if still inside the 30 day window. */
export function getActiveReferral(): { visitorId: string } | null {
  if (getConsent() !== 'accepted') return null
  const raw = read(local(), REFERRAL_KEY)
  if (!raw) return null
  try {
    const stored = JSON.parse(raw) as StoredReferral
    if (Date.now() - stored.at > REFERRAL_DAYS * 86400000) {
      write(local(), REFERRAL_KEY, null)
      return null
    }
    return { visitorId: stored.visitorId }
  } catch {
    return null
  }
}

export function getQuestionnaireSessionId(reset = false): string {
  let id = reset ? null : read(session(), QUESTIONNAIRE_SESSION_KEY)
  if (!id) {
    id = newId()
    write(session(), QUESTIONNAIRE_SESSION_KEY, id)
  }
  return id
}

export function peekQuestionnaireSessionId(): string | null {
  return read(session(), QUESTIONNAIRE_SESSION_KEY)
}

export function trackQuestionnaire(
  event: 'start' | 'step' | 'complete' | 'cart' | 'error',
  extra: { stepKind?: string; stepIndex?: number; rooms?: unknown[] } = {},
) {
  const sessionId = event === 'start' ? getQuestionnaireSessionId(true) : peekQuestionnaireSessionId()
  if (!sessionId) return
  void apiFetch('/api/events', { body: { sessionId, event, ...extra } }).catch(() => {})
}

/** A page that crashed in this browser: reported once per message so the cause can be found. */
const reportedErrors = new Set<string>()
export function reportClientError(error: unknown, where: { stepKind?: string; stepIndex?: number } = {}) {
  const err = error instanceof Error ? error : new Error(String(error))
  const key = `${err.message}|${where.stepKind ?? ''}`
  if (reportedErrors.has(key) || reportedErrors.size > 5) return
  reportedErrors.add(key)
  const sessionId = peekQuestionnaireSessionId() || getVisitorId()
  void apiFetch('/api/events', {
    body: {
      sessionId,
      event: 'error',
      stepKind: where.stepKind ?? 'page',
      stepIndex: where.stepIndex,
      message: err.message,
      stack: err.stack,
      path: typeof window === 'undefined' ? '' : window.location.pathname,
    },
  }).catch(() => {})
}

/** Questionnaire answers kept for this tab, so a reload (or a page the phone reloaded) continues where it stopped. */
const PROGRESS_KEY = 'pd_questionnaire_progress'
const PROGRESS_HOURS = 6
export function loadQuestionnaireProgress<T>(): { rooms: T[]; stepIndex: number } | null {
  try {
    const saved = JSON.parse(read(session(), PROGRESS_KEY) || 'null')
    if (!saved || !Array.isArray(saved.rooms) || !saved.rooms.length || !Number.isInteger(saved.stepIndex)) return null
    if (Date.now() - Number(saved.savedAt || 0) > PROGRESS_HOURS * 3600_000) return null
    return { rooms: saved.rooms, stepIndex: saved.stepIndex }
  } catch {
    return null
  }
}
export function saveQuestionnaireProgress(rooms: unknown[], stepIndex: number) {
  write(session(), PROGRESS_KEY, JSON.stringify({ rooms, stepIndex, savedAt: Date.now() }))
}
export const clearQuestionnaireProgress = () => write(session(), PROGRESS_KEY, null)

// The gift voucher being redeemed (applied automatically at checkout). Kept in the browser, not only in the tab, so it
// survives signing up, confirming the email in another tab, or coming back the next day.
const VOUCHER_KEY = 'pd_redeem_voucher'
const VOUCHER_KEEP_DAYS = 30
export function getPendingVoucher(): string | null {
  const inTab = read(session(), VOUCHER_KEY)
  if (inTab) return inTab
  try {
    const saved = JSON.parse(read(local(), VOUCHER_KEY) || 'null')
    if (saved && typeof saved.code === 'string' && Date.now() - Number(saved.savedAt) < VOUCHER_KEEP_DAYS * 86400_000) return saved.code
  } catch {
    // an unreadable value is ignored
  }
  return null
}
/** A Petite Friends code from a shared link (/?friend=PF-XXXXXX), offered at checkout for 30 days. */
const FRIEND_KEY = 'pd_friend_code'
export function captureFriendCodeFromUrl() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const code = url.searchParams.get('friend')?.trim().toUpperCase()
  if (!code) return
  url.searchParams.delete('friend')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  if (/^PF-[A-Z0-9]{6}$/.test(code)) setPendingFriendCode(code)
}
export function getPendingFriendCode(): string | null {
  try {
    const saved = JSON.parse(read(local(), FRIEND_KEY) || 'null')
    return saved && typeof saved.code === 'string' && Date.now() - Number(saved.savedAt) < VOUCHER_KEEP_DAYS * 86400_000 ? saved.code : null
  } catch {
    return null
  }
}
export function setPendingFriendCode(code: string | null) {
  write(local(), FRIEND_KEY, code ? JSON.stringify({ code, savedAt: Date.now() }) : null)
}
export function setPendingVoucher(code: string | null) {
  write(session(), VOUCHER_KEY, code)
  write(local(), VOUCHER_KEY, code ? JSON.stringify({ code, savedAt: Date.now() }) : null)
}
