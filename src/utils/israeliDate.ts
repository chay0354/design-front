/** YYYY-MM-DD (or a full timestamp) to DD/MM/YYYY; '' when it is not a date. */
export function isoToIsraeli(iso?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** DD/MM/YYYY to YYYY-MM-DD; '' when it is not a real calendar day. */
export function israeliToIso(text: string): string {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim())
  if (!m) return ''
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const at = new Date(Date.UTC(y, mo - 1, d))
  if (y < 1900 || at.getUTCFullYear() !== y || at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d) return ''
  return `${m[3]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** What the field shows while typing: the slashes come by themselves; deleting them works too. */
export function typeIsraeliDate(next: string, before = ''): string {
  const value = isoToIsraeli(next) || next.replace(/[.-]/g, '/').replace(/[^\d/]/g, '')
  if (value.length < before.length) return value
  if (/^\d{1,2}\/\d{0,2}$|^\d{1,2}\/\d{1,2}\/\d{0,4}$/.test(value)) {
    const [d, m, y] = value.split('/')
    if (y !== undefined) return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`
    return m.length === 2 ? `${d.padStart(2, '0')}/${m}/` : `${d.padStart(2, '0')}/${m}`
  }
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length < 2) return digits
  if (digits.length < 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}
