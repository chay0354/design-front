import { useEffect, useRef, useState } from 'react'
import { isoToIsraeli, israeliToIso, typeIsraeliDate } from '../utils/israeliDate'

/**
 * A date typed and shown the Israeli way (DD/MM/YYYY) on every phone and browser; the browser's own date field follows the
 * device language and showed MM/DD/YYYY. The value in and out stays YYYY-MM-DD.
 */
export function DateField({ value, onChange, max, label, required }: { value: string; onChange: (iso: string) => void; max?: string; label?: string; required?: boolean }) {
  const [text, setText] = useState(() => isoToIsraeli(value))
  const [left, setLeft] = useState(false)
  const sent = useRef(value)
  useEffect(() => {
    if (value === sent.current) return
    sent.current = value
    setText(isoToIsraeli(value))
  }, [value])
  const iso = israeliToIso(text)
  const tooLate = Boolean(iso && max && iso > max)
  const problem = !text ? '' : tooLate ? 'התאריך עוד לא הגיע. בדקו את השנה.' : !iso && (left || text.length === 10) ? 'כתבו תאריך מלא: יום/חודש/שנה, למשל 18/10/2022.' : ''
  return (
    <span className="date-field">
      <input
        type="text"
        inputMode="numeric"
        dir="ltr"
        placeholder="DD/MM/YYYY"
        autoComplete="off"
        maxLength={10}
        aria-label={label}
        aria-required={required}
        aria-invalid={Boolean(problem)}
        value={text}
        onFocus={() => setLeft(false)}
        onBlur={() => setLeft(true)}
        onChange={(e) => {
          const next = typeIsraeliDate(e.target.value, text)
          setText(next)
          const date = israeliToIso(next)
          const out = date && !(max && date > max) ? date : ''
          if (out === sent.current) return
          sent.current = out
          onChange(out)
        }}
      />
      {problem && <small role="alert">{problem}</small>}
    </span>
  )
}
