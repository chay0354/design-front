import { COMPOSITIONS, TREATMENTS, matrixStatus, renderElevation } from './mainWallEngine'
import { Zoomable } from './GuideZoom'
import '../../styles/main-wall.css'

type Treatment = { name: string; spec: string }
type Composition = { name: string; sizes: number[][]; defaultSize: number[] | null; desc?: string }

/**
 * THE MAIN WALL in the package: the live front of this room's wall (the treatment the studio set, the real shade,
 * the studio's composition). No treatment picker, no personal plan, no collection art. Blocked combinations never render.
 */
export function MainWallScreen({
  layout,
  composition,
  size,
  shadeHex,
  shadeName,
  onGuide,
  onBack,
}: {
  /** PD-W01..PD-W08 from the studio. */
  layout?: string
  /** C02 / C03 / C06 / CC1 / CC2 from the studio. */
  composition?: string
  size?: number[]
  shadeHex?: string
  shadeName?: string
  onGuide: () => void
  onBack: () => void
}) {
  const code = layout?.replace(/^PD-/, '') || ''
  const t = (TREATMENTS as Record<string, Treatment>)[code]
  const c = composition ? (COMPOSITIONS as Record<string, Composition>)[composition] : undefined
  const legal = Boolean(t && c && matrixStatus(code, composition) !== 'blocked')
  const chosenSize = size && c?.sizes.some((s) => s[0] === size[0] && s[1] === size[1]) ? size : c?.defaultSize || null
  const hex = /^#[0-9a-f]{6}$/i.test(shadeHex || '') ? shadeHex! : ''
  const svg = legal && hex ? (renderElevation({ treatment: code, composition, size: chosenSize, shadeHex: hex }) as { svg: string }).svg : ''
  return (
    <main className="mw-screen" data-main-wall-screen>
      <button type="button" className="pd-depth-back" onClick={onBack}>
        חזרה לחבילת העיצוב →
      </button>
      <header className="mw-cover">
        <div className="mw-eyebrow">THE MAIN WALL</div>
        <h1>הקיר המרכזי</h1>
        <p>נקודת המוצא לעיצוב החדר.</p>
      </header>
      {t ? (
        <section className="mw-section" data-treatment={code}>
          <h2>{t.name}</h2>
          <p>{t.spec}</p>
          {shadeName && <p className="mw-note" data-shade>הגוון שנבחר: {shadeName}</p>}
          {svg ? (
            <Zoomable label="פריסת הקיר">
              <div className="mw-elevation" data-elevation dangerouslySetInnerHTML={{ __html: svg }} />
            </Zoomable>
          ) : (
            <p className="mw-note" data-elevation-pending>
              {c && !legal ? '' : 'חזית הקיר עם הקומפוזיציה והמידות תתעדכן כאן לאחר שהסטודיו ישלים את פריסת התמונות לחדר.'}
            </p>
          )}
          {svg && c && <p className="mw-note">{c.name}{c.desc ? ` · ${c.desc}` : ''}. 10 ס״מ בין קצוות המסגרות; גובה התחתית נמדד מהרצפה. מידת ההדפס המדויקת ברשימת הקניות.</p>}
        </section>
      ) : (
        <section className="mw-section" data-elevation-pending>
          <p>טיפול הקיר של החדר ייקבע בסטודיו ויוצג כאן.</p>
        </section>
      )}
      <section className="mw-section center">
        <button type="button" className="cta" data-main-wall-guide-link onClick={onGuide}>
          למדריך הקיר המרכזי ←
        </button>
      </section>
    </main>
  )
}
