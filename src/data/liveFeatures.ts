import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'

/**
 * Which parts of the club are really open right now. Texts that mention them appear by themselves when the studio
 * publishes the content, and are hidden until then. Unknown (offline, first visit) counts as not open.
 */
export interface LiveFeatures { serviceFaq?: Record<string,string>; ella: boolean; masterclass: boolean; edit: boolean; corners: boolean }
const CLOSED: LiveFeatures = { ella: false, masterclass: false, edit: false, corners: false }
const KEY = 'pd-live-features'
let known: LiveFeatures = readSaved()
let asked: Promise<LiveFeatures> | null = null
/** Answered (or given up on) in this visit. A page whose length depends on the answer waits for it. */
let settled = false
const WAIT = 1500

function readSaved(): LiveFeatures {
  try {
    return { ...CLOSED, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<LiveFeatures>) }
  } catch {
    return CLOSED
  }
}

export function loadLiveFeatures() {
  asked ??= apiFetch<LiveFeatures>('/api/help/live', { auth: false }).then((value) => {
    known = { ella: value.ella === true, masterclass: value.masterclass === true, edit: value.edit === true, corners: value.corners === true }
    try {
      localStorage.setItem(KEY, JSON.stringify(known))
    } catch {
      // private mode: asked again on the next visit
    }
    known = {...known,serviceFaq:value.serviceFaq}
    return known
  }).catch(() => {
    asked = null
    return known
  }).finally(() => {
    settled = true
  })
  return asked
}

export function useLiveFeatures(refresh = false): LiveFeatures {
  const [live, setLive] = useState(refresh ? CLOSED : known)
  useEffect(() => {
    let active = true
    if (refresh && settled) asked = null
    void loadLiveFeatures().then((value) => active && setLive(refresh && !asked ? CLOSED : value))
    return () => {
      active = false
    }
  }, [refresh])
  return live
}

export function useLiveFeaturesSettled(): boolean {
  const [done, setDone] = useState(settled)
  useEffect(() => {
    if (done) return
    const finish = () => setDone(true)
    void loadLiveFeatures().then(finish)
    const timer = setTimeout(finish, WAIT)
    return () => clearTimeout(timer)
  }, [done])
  return done
}
