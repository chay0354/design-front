/**
 * The site's shared visual language (home page, questionnaire and the pages that follow them):
 * colors, the star divider and the small English section label.
 */
export const BRAND = {
  ink: '#3C3834',
  body: '#544D47',
  muted: '#7E7469',
  olive: '#6E7257',
  sage: '#9A9C88',
  star: '#8B6A3E',
  bgLight: '#F8F6F2',
  bgMuted: '#EFECE7',
  progress: '#6F5B4B',
  progressTrack: '#E3D9CE',
  /** Primary action buttons in the new design language (rectangular, white text). */
  brown: '#7F5E40',
}

/** Four-point star between two sage lines. */
export function BrandDivider({ className = 'my-3.5 sm:my-5' }: { className?: string }) {
  return (
    <div className={`mx-auto flex w-44 items-center gap-2.5 ${className}`} aria-hidden="true">
      <span className="h-[1.5px] flex-1 bg-[#A9AA97]" />
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill={BRAND.star}>
        <path d="M12 1.5c.5 4.8 2.2 8.5 10.5 10.5-8.3 2-10 5.7-10.5 10.5-.5-4.8-2.2-8.5-10.5-10.5C9.8 10 11.5 6.3 12 1.5z" />
      </svg>
      <span className="h-[1.5px] flex-1 bg-[#A9AA97]" />
    </div>
  )
}

/** "07 | THE COMPLETE DESIGN PACKAGE" — small, spaced, left-to-right. */
export function SectionLabel({ children, className = '' }: { children: string; className?: string }) {
  return (
    <p className={`text-[10.5px] tracking-[0.28em] text-[#7E7469] uppercase [direction:ltr] ${className}`}>{children}</p>
  )
}
