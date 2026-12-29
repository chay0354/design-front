import { useState } from 'react'
import { uploadTracked } from '../../data/siteMedia'
import { inputClass, secondaryButton } from './shared'

/** An address field with an upload button beside it, so pictures and videos go up from the admin with no outside service. */
export function MediaField({ value, placeholder, accept = 'image/*', onChange }: { value: string; placeholder: string; accept?: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      onChange(await uploadTracked(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="flex items-center gap-2">
        {value && accept.startsWith('image') && <img src={value} alt="" className="h-9 w-9 shrink-0 rounded-sm object-cover" />}
        <input className={inputClass} dir="ltr" placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
        <label className={`${secondaryButton} shrink-0 cursor-pointer focus-within:outline focus-within:outline-2`}>
          {busy ? 'מעלה…' : 'העלאה'}
          <input type="file" className="sr-only" accept={accept} disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void upload(file) }} />
        </label>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  )
}
