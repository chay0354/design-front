import '../styles/meet-ella.css'

/**
 * Meet Ella: the studio's digital interior designer.
 * - "mini": the purchase screens' banner (name and role only)
 * - "card": with her description (package preview)
 * - "full": with the consult action (Petite Club). The action opens only once her engine is live.
 */
export function MeetElla({ variant = 'full' }: { variant?: 'mini' | 'card' | 'full' }) {
  const ready = false
  return (
    <div className={`meet-ella ${variant}`} data-meet-ella={variant}>
      <div className="ella-head">
        <div className="ella-name">
          <span>MEET</span>
          <strong>Ella</strong>
        </div>
        <div className="ella-role">מעצבת הפנים הדיגיטלית שלכם</div>
      </div>
      {variant !== 'mini' && (
        <p>
          מכירה את חבילות העיצוב שלכם ומלווה אתכם לאורך תהליך יישום העיצוב, עונה על שאלות ומייעצת מתוך הידע והניסיון המקצועי של
          הסטודיו.
        </p>
      )}
      {variant === 'full' && (
        <>
          <button className="ella-cta" type="button" disabled={!ready} aria-describedby={ready ? undefined : 'ella-soon'}>
            להתייעצות עם אלה ←
          </button>
          {!ready && (
            <span id="ella-soon" className="ella-soon">
              בקרוב
            </span>
          )}
        </>
      )}
    </div>
  )
}
