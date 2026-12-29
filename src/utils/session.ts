const ADMIN_KEY = 'pd-admin-here'
const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Someone is signed in on this device (known at once, before the account itself is loaded). */
export function hasStoredSession(): boolean {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key))
  } catch {
    return false
  }
}

/** The signed-in person is studio staff: customer pages wait for the redirect instead of showing for a moment. Only a display hint. */
export const isAdminHere = () => hasStoredSession() && read(ADMIN_KEY) === '1'
export function rememberAdmin(isAdmin: boolean) {
  try {
    if (isAdmin) localStorage.setItem(ADMIN_KEY, '1')
    else localStorage.removeItem(ADMIN_KEY)
  } catch {
    // private mode: no hint
  }
}
