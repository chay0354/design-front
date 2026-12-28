import { PrivateImage } from './PrivateImage'
import '../../styles/main-wall.css'

export type CornersGuideData = {
  title: string
  subtitle: string
  closing: string
  /** False while only the studio sees it, for review. */
  open: boolean
  chapters: { n: string; title: string; corners: { title: string; text: string; image: string }[] }[]
}

/** DESIGNED CORNERS V6 as live RTL text, by age (no download, print or share). */
export function CornersGuide({ guide }: { guide: CornersGuideData }) {
  return (
    <article className="mw-guide" data-corners-guide>
      {!guide.open && <p className="mw-note" role="status">תצוגה לסטודיו בלבד. המדריך עדיין סגור ללקוחות.</p>}
      <header className="mw-cover">
        <div className="mw-eyebrow">DESIGNED CORNERS</div>
        <h1>{guide.title}</h1>
        <p>{guide.subtitle}</p>
      </header>
      <nav className="mw-jump" aria-label="פרקי המדריך">
        {guide.chapters.map((c, i) => <a key={c.title} href={`#corners-${i}`}>{c.title}</a>)}
      </nav>
      {guide.chapters.map((chapter, i) => (
        <section key={chapter.title} id={`corners-${i}`} className="mw-section" aria-labelledby={`corners-${i}-title`}>
          {chapter.n && <span className="mw-n mw-chapter-n" aria-hidden>{chapter.n}</span>}
          <h2 id={`corners-${i}-title`}>{chapter.title}</h2>
          <ol className="mw-plans">
            {chapter.corners.map((corner) => (
              <li key={corner.image}>
                <PrivateImage guide="corners" name={corner.image} alt={corner.title} />
                <div>
                  <h3>{corner.title}</h3>
                  <p>{corner.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <p className="mw-note mw-closing">{guide.closing}</p>
    </article>
  )
}
