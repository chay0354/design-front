import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase env: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
}

/**
 * The site agent reads the site's pages in hidden frames (?agentSnapshot=1). Those frames must not
 * share the admin's login: several copies refreshing the same session at once make Supabase revoke it
 * ("Not signed in") and sign the admin out mid-conversation. So they run as an anonymous visitor.
 */
const snapshotFrame = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('agentSnapshot')

export const supabase = snapshotFrame
  ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'pd-agent-snapshot' } })
  : createClient(supabaseUrl, supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } })
