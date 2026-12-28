import { amountText } from '../../utils/questionnaire'
import type { ReactNode } from 'react'

/**
 * Shared pieces of the V11 handoff screens. The look comes from the handoff CSS
 * (src/styles/v11/sNN.css, scoped per screen); these only repeat its markup.
 */

export function SignatureSparkle() {
  return (
    <div className="pd-signature" aria-hidden="true">
      <svg viewBox="0 0 20 20">
        <path d="M10 0Q12 8 20 10Q12 12 10 20Q8 12 0 10Q8 8 10 0" />
      </svg>
    </div>
  )
}

/** The text sparkle used by screens 06–12 (`.signature`). */
export function TextSignature() {
  return (
    <div className="signature" aria-hidden="true">
      ✦
    </div>
  )
}

export function ArrowIcon({ size = 20 }: { size?: number }) {
  return (
    <svg fill="none" height={size} width={size} stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 12H4m7-7-7 7 7 7" />
    </svg>
  )
}

/** Five questionnaire stages, the active one on the right. */
export function StageProgress({ stage }: { stage: number }) {
  return (
    <div aria-label={`שלב ${stage} מתוך 5`} className="pd-progress" data-progress={`${stage}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n < stage ? 'is-complete' : n === stage ? 'is-current' : ''} />
      ))}
    </div>
  )
}

export function StepEyebrow({ number, label }: { number: number; label: string }) {
  return (
    <p className="pd-eyebrow">
      <span className="step-number">{String(number).padStart(2, '0')}</span> | {label}
    </p>
  )
}

export function StepNav({
  onBack,
  onNext,
  nextDisabled,
  backLabel = 'חזרה',
  nextLabel = 'המשך',
  backDisabled,
}: {
  onBack: () => void
  onNext: () => void
  nextDisabled?: boolean
  backLabel?: ReactNode
  nextLabel?: ReactNode
  backDisabled?: boolean
}) {
  return (
    <div className="nav">
      <button type="button" className="pd-button pd-button-secondary" onClick={onBack} disabled={backDisabled}>
        {backLabel}
      </button>
      <button type="button" className="pd-button pd-button-primary" onClick={onNext} disabled={nextDisabled}>
        {nextLabel} <ArrowIcon />
      </button>
    </div>
  )
}

/** Swatches of a palette, light to dark as in the handoff. */
export function Swatches({ colors, className = 'swatches' }: { colors: string[]; className?: string }) {
  return (
    <div className={className} aria-label="פלטת גוונים">
      {colors.map((hex, index) => (
        <i key={`${hex}-${index}`} style={{ background: hex }} />
      ))}
    </div>
  )
}

/** A collection name as approved in V12: English in Georgia (when the theme has one), the Hebrew catalog name under it. */
export function CollectionName({ en, he, enClassName = 'collection' }: { en?: string; he: string; enClassName?: string }) {
  return (
    <>
      {en && (
        <div className={enClassName} dir="ltr" lang="en">
          {en}
        </div>
      )}
      <div className="collection-he" dir="rtl" lang="he">
        {he}
      </div>
    </>
  )
}

/** Hebrew subtitle under a Georgia brand name (Petite Club, Petite Friends). */
export function BrandHebrew({ children }: { children: ReactNode }) {
  return (
    <div className="brand-he" dir="rtl" lang="he">
      {children}
    </div>
  )
}

/** A price with the ₪ sign on the left of the number (V12). */
/** The large price of the renewal screens: the number, then a small shekel sign on its left. */
export function BigIls({ value }: { value: number }) {
  return (
    <bdi dir="ltr" style={{ whiteSpace: 'nowrap' }}>
      <span className="small-ils">₪</span>
      {amountText(value)}
    </bdi>
  )
}

export function Ils({ value }: { value: number }) {
  return (
    <bdi dir="ltr" style={{ whiteSpace: 'nowrap' }}>
      ₪ {amountText(value)}
    </bdi>
  )
}
