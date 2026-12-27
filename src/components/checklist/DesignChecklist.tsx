import { useEffect } from 'react'
import { useRoomWorkspace } from '../../utils/useRoomWorkspace'
import '../../styles/checklist.css'

/** Stable internal task ids (PD_Design_Checklist_Implementation, 24.12) — never shown to the customer. */
export type ChecklistTaskId =
  | 'measure' | 'fit' | 'frames' | 'order' | 'delivery'
  | 'pro' | 'paint_tools' | 'install_tools' | 'included' | 'sample'
  | 'arrived' | 'prep' | 'mark'
  | 'walls' | 'assembly' | 'styling' | 'own' | 'photo'

export type ChecklistLink = 'measures' | 'self' | 'tasks' | 'shopping' | 'main-wall' | 'corners' | 'story'

type Task = { id: ChecklistTaskId; text: string; note?: [before: string, link: ChecklistLink, label: string, after: string] }

// The approved Muse text (25.12), 18 tasks in 4 chapters (5/5/3/5).
export const CHAPTERS: { n: string; title: string; tasks: Task[] }[] = [
  {
    n: '01',
    title: 'תכנון והזמנות',
    tasks: [
      { id: 'measure', text: 'מדדו את הקירות, גובה התקרה, הפתחים והריהוט הקיים.', note: ['שמרו את המידות גם לעיצובים הבאים ב״', 'measures', 'מדדתי ושמרתי', '״.'] },
      { id: 'fit', text: 'ודאו שמידות הפריטים מתאימות לחדר ולריהוט שנשאר.' },
      { id: 'frames', text: 'בדקו התאמה בין מידות האיורים למסגרות, אם נרכשים בנפרד.' },
      { id: 'order', text: 'הזמינו את הפריטים מרשימת הקניות.', note: ['ל', 'shopping', 'רשימת הקניות', '.'] },
      { id: 'delivery', text: 'בדקו מועדי אספקה ותכננו את הביצוע בהתאם.', note: ['מועדים ותזכורות אפשר לרשום ב״', 'self', 'פתק לעצמי', '״.'] },
    ],
  },
  {
    n: '02',
    title: 'מתכוננים לביצוע',
    tasks: [
      { id: 'pro', text: 'נעזרים בבעלי מקצוע? קבלו הצעות מחיר ותאמו מועד.' },
      { id: 'paint_tools', text: 'צובעים לבד? ודאו שיש רולר, מברשת, מגש, טייפ ויריעות הגנה.' },
      { id: 'install_tools', text: 'מתקינים לבד? הכינו מטר, פלס, מקדחה ומחברים מתאימים.' },
      { id: 'included', text: 'בדקו אילו כלים ואביזרי התקנה כבר כלולים במוצרים.' },
      { id: 'sample', text: 'מתלבטים בגוון? בדקו דוגמית בתאורת החדר.' },
    ],
  },
  {
    n: '03',
    title: 'רגע לפני שמתחילים',
    tasks: [
      { id: 'arrived', text: 'ודאו שהפריטים הדרושים לשלב הבא הגיעו ותקינים.' },
      { id: 'prep', text: 'פנו את אזור העבודה והגנו על הרצפה והרהיטים.' },
      { id: 'mark', text: 'סמנו את מיקום הפריטים לפני תלייה וקידוח; בדקו התאמה לתשתיות.' },
    ],
  },
  {
    n: '04',
    title: 'מהעיצוב למציאות',
    tasks: [
      { id: 'walls', text: 'השלימו תיקוני קיר, צביעה וטפטים או מדבקות לפי החבילה.', note: ['למדריך ', 'main-wall', 'הקיר המרכזי', '.'] },
      { id: 'assembly', text: 'מקמו את הריהוט והתקינו תאורה, וילונות, מדפים ותמונות לפי הצורך.' },
      { id: 'styling', text: 'שלבו את השטיח, הטקסטיל והאביזרים והשלימו את הפינות.', note: ['ל', 'corners', 'פינות המעוצבות', '.'] },
      { id: 'own', text: 'יש משימות נוספות? רשמו אותן.', note: ['מקום לכל מה שעוד נשאר ב״', 'tasks', 'עוד רגע קורה', '״.'] },
      { id: 'photo', text: 'רוצים לשמור מזכרת? צלמו את החדר המעוצב.', note: ['ל־', 'story', 'My Room Story', '.'] },
    ],
  },
]

/** What the package holds, used to show only the relevant tasks (V8 rules). Unknown → the task stays. */
export type ChecklistFacts = {
  /** Item names in the package (empty: nothing is known, every task shows). */
  items: string[]
  /** paint | wallpaper | stickers | '' (from the questionnaire / studio). */
  wall: string
}

export function relevantTasks(facts: ChecklistFacts): Set<ChecklistTaskId> {
  const all = CHAPTERS.flatMap((c) => c.tasks.map((t) => t.id))
  if (!facts.items.length && !facts.wall) return new Set(all)
  const names = facts.items.join(' | ')
  const has = (re: RegExp) => re.test(names)
  const paint = facts.wall === 'paint' || has(/צבע|נירלט|paint/i)
  const wallTreatment = paint || /wallpaper|sticker|covering|טפט|מדבק/.test(facts.wall) || has(/טפט|מדבק|wallpaper|sticker/i)
  const framesSeparate = has(/מסגר|frame/i) && has(/איור|פוסטר|הדפס|poster|print/i)
  const install = has(/מדף|מנור|אהיל|וילון|מסגר|מתלה|תאור|shelf|lamp|curtain|frame|hook/i)
  const hide = new Set<ChecklistTaskId>()
  if (!framesSeparate) hide.add('frames')
  if (!paint) hide.add('paint_tools').add('sample')
  if (!wallTreatment) hide.add('walls')
  if (!install) hide.add('install_tools').add('mark')
  return new Set(all.filter((id) => !hide.has(id)))
}

type Marks = Record<string, Record<string, boolean>>

export function DesignChecklist({
  userId,
  roomKey,
  packageId,
  roomTitle,
  collection,
  facts,
  available,
  onLink,
  onBack,
}: {
  userId: string
  roomKey: string
  /** The package instance: marks never carry over to a new package in the same room. */
  packageId: string
  roomTitle: string
  collection: string
  facts: ChecklistFacts
  /** Link targets that exist for this room (a missing target shows plain text, never a broken link). */
  available: Set<ChecklistLink>
  onLink: (link: ChecklistLink) => void
  onBack: () => void
}) {
  const cacheKey = `petite-checklist:${userId}:${roomKey}`
  const [marks, setMarks, status] = useRoomWorkspace<Marks>(userId, roomKey, 'checklist', cacheKey, () => {
    try {
      const raw = localStorage.getItem(cacheKey)
      const parsed = raw ? (JSON.parse(raw) as Marks) : {}
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  })
  const mine = marks[packageId] || {}
  const show = relevantTasks(facts)
  const toggle = (id: string, done: boolean) => setMarks((m) => ({ ...m, [packageId]: { ...(m[packageId] || {}), [id]: done } }))

  // Back from a notes tab / guide: return to the place in the list.
  useEffect(() => {
    const y = Number(sessionStorage.getItem('pd-checklist-scroll') || 0)
    if (y) requestAnimationFrame(() => window.scrollTo(0, y))
    sessionStorage.removeItem('pd-checklist-scroll')
  }, [])
  const follow = (link: ChecklistLink) => {
    sessionStorage.setItem('pd-checklist-scroll', String(window.scrollY))
    onLink(link)
  }

  return (
    <main className="pd-checklist-page" data-checklist>
      <button type="button" className="pd-back" onClick={onBack}>
        חזרה לחבילת העיצוב →
      </button>
      <section className="pd-checklist" aria-label="צ׳קליסט לביצוע מדויק">
        <header className="pd-cover">
          <div className="pd-eyebrow">THE DESIGN CHECKLIST</div>
          <h1 className="pd-title">צ׳קליסט לביצוע מדויק</h1>
          <div className="pd-rule" aria-hidden>
            <span />
            <svg viewBox="0 0 18 26" width="12" height="18">
              <path d="M9 0 L11 10 L18 13 L11 16 L9 26 L7 16 L0 13 L7 10 Z" fill="currentColor" />
            </svg>
            <span />
          </div>
          <p className="pd-sub">הפרטים הקטנים שעושים את ההבדל הגדול.</p>
          {(roomTitle || collection) && (
            <p className="pd-room" data-checklist-room>
              {[roomTitle, collection].filter(Boolean).join(' · ')}
            </p>
          )}
        </header>
        <div className="pd-body">
          {CHAPTERS.map((chapter) => {
            const tasks = chapter.tasks.filter((t) => show.has(t.id))
            if (!tasks.length) return null
            return (
              <div key={chapter.n} role="group" aria-labelledby={`pd-ch-${chapter.n}`}>
                <div className="pd-ch">
                  <div className="pd-topline-a" />
                  <div className="pd-topline-b" />
                  <div className="pd-num" data-n={chapter.n} aria-hidden>
                    {chapter.n}
                  </div>
                  <h2 className="pd-chtitle" id={`pd-ch-${chapter.n}`}>
                    {chapter.title}
                  </h2>
                </div>
                {tasks.map((task, i) => {
                  const done = mine[task.id] === true
                  const inputId = `pd-task-${task.id}`
                  return (
                    <div key={task.id} className={`pd-task${i === tasks.length - 1 ? ' pd-last' : ''}${done ? ' is-done' : ''}`} data-task={task.id}>
                      <input id={inputId} type="checkbox" className="pd-check" checked={done} disabled={status === 'loading'} onChange={(e) => toggle(task.id, e.target.checked)} />
                      <div className="pd-txt">
                        <label htmlFor={inputId}>{task.text}</label>
                        {task.note && (
                          <div className="pd-note">
                            {task.note[0]}
                            {available.has(task.note[1]) ? (
                              <button type="button" className="pd-link" data-link={task.note[1]} onClick={() => follow(task.note![1])}>
                                {task.note[2]}
                              </button>
                            ) : (
                              task.note[2]
                            )}
                            {task.note[3]}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
          <div className="pd-foot">
            {status === 'local' ? 'הסימונים נשמרו במכשיר ויסונכרנו כשהחיבור יחזור.' : 'הסימונים נשמרים לחדר שלכם.'}
          </div>
        </div>
      </section>
    </main>
  )
}
