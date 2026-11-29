import { useMemo, useState } from 'react'
import { cardClass } from './shared'

type MatchStatus = 'match' | 'rename' | 'images' | 'none' | 'extra'
type ColorKey = 'a' | 'w' | 'p' | 'c' | 'v' | 'b' | 'y'

/** [site theme, bookmark theme, status, AliExpress items, other-store items, images/files, note, colors] */
type Row = [string, string, MatchStatus, number, number, number, string, ColorKey[]?]

interface AgeBlock {
  age: string
  rows: Row[]
}
interface GenderBlock {
  id: 'boy' | 'girl' | 'unisex'
  name: string
  ages: AgeBlock[]
}

const COLORS: Record<ColorKey, [string, string]> = {
  a: ['אפורים', '#868C8C'],
  w: ['חמים טבעיים', '#AEB29B'],
  p: ['ורודים', '#D4939A'],
  c: ['צבעונית', '#CC9978'],
  v: ['ירוקים', '#9BAA9E'],
  b: ['כחולים', '#90B1C0'],
  y: ['צהובים', '#E8C878'],
}
const BASE_COLORS: ColorKey[] = ['a', 'w']

const STATUS_LABEL: Record<MatchStatus, string> = {
  match: 'מתאים',
  rename: 'שם שונה, לאישור',
  images: 'רק תמונות',
  none: 'אין נתונים',
  extra: 'לא בקטלוג, לאישור',
}
const STATUS_COLOR: Record<MatchStatus, string> = {
  match: 'text-[#5F7A5A] border-[#5F7A5A]',
  rename: 'text-[#B8862F] border-[#B8862F]',
  extra: 'text-[#B8862F] border-[#B8862F]',
  images: 'text-[#6B7F93] border-[#6B7F93]',
  none: 'text-[#A79F96] border-[#A79F96]',
}

const DATA: GenderBlock[] = [
  {
    id: 'boy',
    name: 'בנים',
    ages: [
      {
        age: '0-2',
        rows: [
          ['ספארי', 'ספארי', 'match', 4, 0, 5, ''],
          ['הרפתקאות', 'הרפתקאות', 'match', 1, 0, 2, ''],
          ['ים וספינות', 'ים וספנות', 'images', 0, 0, 2, 'שם שונה (ספנות / ספינות). בסימניות רק תמונות.'],
          ['כלי תחבורה', 'כלי תחבורה', 'images', 0, 0, 1, 'בסימניות רק תמונה אחת, אין קישורי מוצר.'],
        ],
      },
      {
        age: '3-5',
        rows: [
          ["גיבורי על ג'וניור", "גיבורי על ג'וניור", 'match', 14, 7, 3, ''],
          ['דינוזאורים', 'דינוזאורים', 'match', 10, 1, 1, ''],
          ['חלל', 'חלל', 'match', 12, 9, 2, 'חלק מהסימניות הן כתובות גולמיות או תגית ("#חלל"), צריך להשלים שם.'],
          ['טבע וחקר', 'טבע וחקר', 'match', 14, 1, 1, 'חלק מהסימניות הן כתובות גולמיות, צריך להשלים שם.'],
        ],
      },
      {
        age: '6-10',
        rows: [
          ['גיימרים', 'גיימרים', 'match', 15, 5, 1, ''],
          ['גיבורי על', 'גיבורי על מארוול', 'rename', 16, 4, 1, 'שם שונה: באתר "גיבורי על", בסימניות "גיבורי על מארוול".'],
          ['מדע וחקר', 'מדע וחקר', 'match', 15, 4, 1, ''],
          ['כדורגל וספורט', 'כדורגל וספורט', 'match', 13, 5, 2, ''],
        ],
      },
    ],
  },
  {
    id: 'girl',
    name: 'בנות',
    ages: [
      {
        age: '0-2',
        rows: [
          ['פרחים וגן חלומי', 'פרחים וגן חלומי', 'match', 11, 0, 1, '', ['a', 'w', 'p', 'c']],
          ['חיות יער קסומות', 'חיות יער קסומות', 'match', 5, 0, 0, '', ['a', 'w', 'p', 'v']],
          ['ירח, כוכבים ושמיים', '', 'none', 0, 0, 0, 'אין סימניות לנושא הזה.', ['a', 'w', 'p', 'b']],
          ['ים, צדפים ואוצרות קטנים', 'ים, צדפים ואוצרות קטנים', 'match', 2, 0, 0, '', ['a', 'w', 'p', 'b']],
          ['', "וינטג' כפרי", 'extra', 6, 0, 0, 'לא קיים בקטלוג של בנות 0-2. להוסיף נושא, או לשייך לנושא קיים?'],
        ],
      },
      {
        age: '3-5',
        rows: [
          ['פיות ויער קסום', 'פיות ויער קסום', 'match', 1, 0, 0, 'פריט אחד בלבד.', ['a', 'w', 'p', 'v']],
          ['אגדות ונסיכות', '', 'none', 0, 0, 0, 'אין סימניות לנושא הזה.', ['a', 'w', 'p', 'c']],
          ['חד קרן וקשת בענן', '', 'none', 0, 0, 0, 'אין סימניות לנושא הזה.', ['a', 'w', 'p', 'c']],
          ['פרפרים וציפורים', 'פרפרים וציפורים', 'match', 2, 0, 0, '', ['a', 'w', 'c', 'v']],
        ],
      },
      {
        age: '6-10',
        rows: [
          ['בוהו פרחוני וסטייל טבעי', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.', ['a', 'w', 'p', 'c']],
          ['אופנה וסטייל', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.', ['a', 'w', 'v', 'c']],
          ['מוזיקה, ריקוד ובמה', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.', ['a', 'w', 'v', 'c']],
          ['ים, גלישה וחופש', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.', ['a', 'w', 'y', 'c']],
        ],
      },
    ],
  },
  {
    id: 'unisex',
    name: 'ניטרלי (יוניסקס)',
    ages: [
      {
        age: '0-2',
        rows: [
          ['יער נורדי', 'יער נורדי', 'match', 10, 0, 1, ''],
          ['עננים וחלומות', 'עננים וחלומות', 'match', 16, 10, 1, ''],
          ['ספארי פסטל', 'ספארי פסטל', 'match', 6, 0, 0, ''],
          ['חופים וצדפים', 'חופים וצדפים', 'match', 8, 0, 0, ''],
          ['', 'תוספת רכישות לחיפוי קיר דקורטיבי', 'extra', 1, 0, 0, 'נראה כפריט ולא כנושא. להוסיף כפריט לאחד הנושאים?'],
        ],
      },
      {
        age: '3-5',
        rows: [
          ['קמפינג וטבע', 'קמפינג וטבע', 'match', 1, 0, 0, 'פריט אחד בלבד.'],
          ['מתחת למים', 'מתחת למים', 'match', 2, 0, 0, ''],
          ['שמיים וכוכבים', '', 'none', 0, 0, 0, 'אין סימניות לנושא הזה.'],
          ['קרקס וקסם', '', 'none', 0, 0, 0, 'אין סימניות לנושא הזה.'],
        ],
      },
      {
        age: '6-10',
        rows: [
          ['מסעות וגילוי', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.'],
          ['הרפתקה בטבע', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.'],
          ['עולם המוזיקה', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.'],
          ['יצירה והשראה', '', 'none', 0, 0, 0, 'אין סימניות לגיל הזה.'],
        ],
      },
    ],
  },
]

const itemsOf = (row: Row) => row[3] + row[4]
const needsReview = (row: Row) => row[2] === 'rename' || row[2] === 'extra' || row[2] === 'images'

type StatusFilter = 'all' | 'review' | 'none'

function ColorChips({ row }: { row: Row }) {
  if (row[0] === '') return <span className="text-xs text-[#8B8B8B]">-</span>
  const colors = row[7] ?? BASE_COLORS
  return (
    <div className="flex min-w-[170px] flex-wrap gap-1">
      {colors.map((key) => (
        <span
          key={key}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E8DED2] bg-white px-2 py-0.5 text-xs whitespace-nowrap"
        >
          <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLORS[key][1] }} />
          {COLORS[key][0]}
        </span>
      ))}
      {!row[7] && (
        <span className="inline-flex items-center rounded-full border border-dashed border-[#C8B6A6] px-2 py-0.5 text-xs whitespace-nowrap text-[#8B8B8B]">
          +2 להגדרה
        </span>
      )}
    </div>
  )
}

export function PackageMappingTab() {
  const [gender, setGender] = useState<'all' | GenderBlock['id']>('all')
  const [status, setStatus] = useState<StatusFilter>('all')

  const stats = useMemo(() => {
    const rows = DATA.flatMap((g) => g.ages.flatMap((a) => a.rows))
    const slots = rows.filter((r) => r[0] !== '')
    const defined = slots.filter((r) => r[7]).length
    return [
      { value: slots.length, label: 'נושאים באתר (לפי מגדר וגיל)' },
      { value: slots.length * 4, label: 'חבילות בסך הכל (נושא × 4 גוונים)' },
      { value: defined * 4, label: 'חבילות עם גוונים מוגדרים (בנות)' },
      { value: (slots.length - defined) * 2, label: 'גוונים להגדרה (בנים וניטרלי)' },
      { value: slots.filter((r) => itemsOf(r) > 0).length, label: 'נושאים עם קישורי מוצר' },
      { value: slots.filter((r) => r[2] === 'none').length, label: 'נושאים בלי סימניות' },
      { value: rows.filter(needsReview).length, label: 'שורות שדורשות אישור' },
    ]
  }, [])

  const passes = (row: Row) =>
    status === 'all' || (status === 'review' && needsReview(row)) || (status === 'none' && row[2] === 'none')

  const filterButton = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm transition-colors ${
      active ? 'border-[#4A4A4A] bg-[#4A4A4A] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A] hover:bg-[#F9F7F4]'
    }`

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-light text-[#4A4A4A]">מיפוי חבילות: סימניות מול האתר</h2>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          לכל נושא באתר מוצג הנושא המקביל בסימניות, כמה פריטים יש בו, ארבעת הגוונים שלו, ומה צריך לאשר. מקור
          הסימניות: chay-moalem.raindrop.page. מקור הגוונים לבנות: מפת "חדרי ילדים בנות".
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className={`${cardClass} !p-4`}>
            <b className="block text-2xl font-semibold text-[#4A4A4A]">{stat.value}</b>
            <span className="text-xs text-[#8B8B8B]">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={filterButton(gender === 'all')} onClick={() => setGender('all')}>
          כל המגדרים
        </button>
        {DATA.map((g) => (
          <button key={g.id} type="button" className={filterButton(gender === g.id)} onClick={() => setGender(g.id)}>
            {g.name}
          </button>
        ))}
        <span className="mx-2 h-5 w-px bg-[#E8DED2]" />
        <button type="button" className={filterButton(status === 'all')} onClick={() => setStatus('all')}>
          כל הסטטוסים
        </button>
        <button type="button" className={filterButton(status === 'review')} onClick={() => setStatus('review')}>
          דורש אישור
        </button>
        <button type="button" className={filterButton(status === 'none')} onClick={() => setStatus('none')}>
          אין נתונים
        </button>
      </div>

      {DATA.filter((g) => gender === 'all' || g.id === gender).map((g) => {
        const rows = g.ages.flatMap((a) => a.rows)
        const slots = rows.filter((r) => r[0] !== '')
        return (
          <section key={g.id} className="space-y-3">
            <div className="border-t border-[#E8DED2] pt-4">
              <h3 className="text-lg font-medium text-[#4A4A4A]">{g.name}</h3>
              <p className="text-xs text-[#8B8B8B]">
                {slots.filter((r) => itemsOf(r) > 0).length} מתוך {slots.length} נושאים עם קישורי מוצר ·{' '}
                {rows.reduce((sum, r) => sum + itemsOf(r), 0)} קישורי מוצר
              </p>
            </div>

            {g.ages.map((a) => {
              const visible = a.rows.filter(passes)
              return (
                <div key={a.age} className="overflow-hidden rounded-sm border border-[#E8DED2] bg-white">
                  <div className="flex items-center justify-between border-b border-[#E8DED2] bg-[#FBF8F4] px-4 py-3">
                    <h4 className="text-sm font-medium text-[#4A4A4A]">גיל {a.age}</h4>
                    <span className="text-xs text-[#8B8B8B]">
                      {a.rows.reduce((sum, r) => sum + itemsOf(r), 0)} קישורי מוצר
                    </span>
                  </div>
                  {visible.length === 0 ? (
                    <p className="p-4 text-sm text-[#8B8B8B]">אין שורות שמתאימות לסינון.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#E8DED2] text-xs text-[#8B8B8B]">
                            <th className="px-4 py-2 text-right font-normal">נושא באתר</th>
                            <th />
                            <th className="px-4 py-2 text-right font-normal">נושא בסימניות</th>
                            <th className="px-4 py-2 text-right font-normal">סטטוס</th>
                            <th className="px-4 py-2 text-right font-normal">גוונים</th>
                            <th className="px-4 py-2 text-center font-normal">מוצרים</th>
                            <th className="px-4 py-2 text-center font-normal">תמונות</th>
                            <th className="px-4 py-2 text-right font-normal">הערה</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visible.map((row) => (
                            <tr key={`${row[0]}-${row[1]}`} className="border-b border-[#EFE7DC] align-top last:border-b-0">
                              <td className="px-4 py-2.5 text-[#4A4A4A]">
                                {row[0] || <span className="text-xs text-[#8B8B8B]">אין</span>}
                              </td>
                              <td className="text-[#8B8B8B]">←</td>
                              <td className="px-4 py-2.5 text-[#4A4A4A]">
                                {row[1] || <span className="text-xs text-[#8B8B8B]">אין</span>}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-0.5 text-xs whitespace-nowrap ${STATUS_COLOR[row[2]]}`}
                                >
                                  {STATUS_LABEL[row[2]]}
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                <ColorChips row={row} />
                              </td>
                              <td className="px-4 py-2.5 text-center tabular-nums">{itemsOf(row) || '-'}</td>
                              <td className="px-4 py-2.5 text-center tabular-nums">{row[5] || '-'}</td>
                              <td className="min-w-[150px] px-4 py-2.5 text-xs text-[#8B8B8B]">{row[6]}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        )
      })}

      <div className="space-y-1 border-t border-[#E8DED2] pt-4 text-xs text-[#8B8B8B]">
        <p>
          גוונים: לכל נושא יש 4 גוונים, ולכן כל נושא הוא 4 חבילות (נושא × גוון). בבנות הגוונים נלקחו מהמפה: בכל
          נושא יש "אפורים" ו"חמים טבעיים", ועוד שני גוונים לפי הנושא. הפריטים של נושא וגיל נכנסים לארבעת הגוונים
          שלו, ופריטים שתלויים בצבע יסומנו ידנית.
        </p>
        <p>
          בנים וניטרלי: המפה שהתקבלה היא של בנות בלבד. בשורות שלהם סומנו שני הגוונים המשותפים (אפורים וחמים
          טבעיים), ושני הגוונים הנוספים לכל נושא ממתינים להגדרה.
        </p>
        <p>
          בסימניות אין עדיין שיוך גוון לכל פריט (יש תגיות "Color: xx-N" שלא פוענחו), לכן כרגע אין שיוך של פריט
          לגוון מסוים.
        </p>
        <p>
          פריטים קבועים: לגיל 0-2 יש 10 פריטים (עיצוב הבסיס, משלימים את הקסם, ריהוט משלים לבחירה) שיכנסו לכל
          חבילות הגיל. לגילאי 3-5 ו-6-10 אין כרגע.
        </p>
        <p>
          "תמונות וקבצים" הם חומר עבודה (תמונות הצצה או השראה) ולא קישורי מוצר. אחרי אישור, אפשר לחבר תמונות
          הצצה לגוונים המתאימים.
        </p>
      </div>
    </div>
  )
}
