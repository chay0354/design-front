import { useEffect, useRef, useState } from 'react'

const HEX_RE = /^#[0-9A-Fa-f]{6}$/

/** Soft tones used in the site's palettes, to pick from quickly. */
const PRESETS = [
  '#FFFFFF', '#F8F6F2', '#EFE6DD', '#E3D9CE', '#D8C8B4', '#C9B48C', '#B08A5E', '#8B6A3E', '#6F5B4B', '#3C3834',
  '#F4E1E1', '#E9C6C6', '#D9A5A5', '#C98492', '#E8DDF0', '#C9B8DD', '#DDE8F0', '#B9CFE0', '#8FB0CC', '#5F7F99',
  '#E4EDE0', '#C9D8BF', '#A9B99A', '#9A9C88', '#6E7257', '#556B4A', '#F6EED7', '#EBD9A8', '#D9BE7A', '#C49A4A',
]

/**
 * A color picker in Hebrew (the browser's own picker opens in English on many phones):
 * a swatch that opens a small panel with ready tones and a color code field.
 */
export function HebrewColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState(value)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => setCode(value), [value])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const valid = HEX_RE.test(value)
  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        aria-label="בחירת צבע"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="h-9 w-9 rounded-full border border-[#D8CFC4] shadow-inner"
        style={{ backgroundColor: valid ? value : '#FFFFFF' }}
      />
      {open && (
        <div role="dialog" aria-label="בחירת צבע" className="absolute top-11 right-0 z-30 w-60 rounded-md border border-[#E8DED2] bg-white p-3 shadow-[0_8px_24px_rgba(60,56,52,0.12)]">
          <p className="mb-2 text-xs font-medium text-[#4A4A4A]">בחירת גוון</p>
          <div className="grid grid-cols-10 gap-1">
            {PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`גוון ${hex}`}
                onClick={() => {
                  onChange(hex)
                  setOpen(false)
                }}
                className={`h-5 w-5 rounded-full border ${value.toUpperCase() === hex ? 'border-[#3C3834] ring-1 ring-[#3C3834]' : 'border-black/10'}`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <label className="mt-3 block text-xs text-[#6B6B6B]">
            קוד צבע (למשל ‎#C9B48C)
            <input
              dir="ltr"
              value={code}
              onChange={(e) => {
                const raw = e.target.value.trim()
                const next = raw.startsWith('#') ? raw : `#${raw}`
                setCode(next)
                if (HEX_RE.test(next)) onChange(next.toUpperCase())
              }}
              className="mt-1 w-full rounded-sm border border-[#E8DED2] px-2 py-1.5 text-left text-sm"
            />
          </label>
          <button type="button" onClick={() => setOpen(false)} className="mt-2 w-full rounded-sm bg-[#4A4A4A] py-1.5 text-xs text-white">
            סגירה
          </button>
        </div>
      )}
    </div>
  )
}
