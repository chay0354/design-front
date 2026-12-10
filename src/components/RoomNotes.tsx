import { useState, type ReactNode } from 'react'
import { useRoomWorkspace } from '../utils/useRoomWorkspace'
import { ArrowLeft, Check, Plus, X } from 'lucide-react'
type NoteTask = { id: string; text: string; done: boolean }
type RoomNotesState = {
  self: string[]
  tasks: NoteTask[]
  measures: string[]
}

const EMPTY_NOTES: RoomNotesState = {
  self: ['', '', ''],
  tasks: [
    { id: 'shelves', text: '', done: false },
    { id: 'paint', text: '', done: false },
    { id: 'frames', text: '', done: false },
  ],
  measures: ['', '', ''],
}

const SELF_PLACEHOLDERS = ['לבדוק מידות הקיר...', 'להשוות גוונים...', 'לתאם הזמנות...']
const TASK_PLACEHOLDERS = ['לתלות את המדפים...', 'לצבוע את הקיר...', 'להכין את התאורה...']
const MEASURE_PLACEHOLDERS = ['רוחב הקיר...', 'גובה התקרה...', 'מידות המיטה...']
const COLLAPSED_LINES = 3

const CARD = 'bg-[#eae4df]'

function NoteCard({
  title,
  description,
  expanded,
  onToggle,
  onAdd,
  children,
}: {
  title: string
  description: string
  expanded: boolean
  onToggle: () => void
  onAdd: () => void
  children: ReactNode
}) {
  return (
    <article className="flex min-w-0 flex-col bg-[#fffdf9] p-2 sm:p-4">
      <h3 className="mb-1 text-center text-sm font-normal text-[#3B302A] sm:text-base">
        {title}
      </h3>
      <p className="mb-2 text-center text-[11px] leading-4">{description}</p>
      <div className="flex-1 space-y-1">{children}</div>
      {(
        <button
          type="button"
          onClick={onAdd}
          className="mt-2 flex w-full items-center justify-center gap-1 py-1.5 text-[13px] text-[#A89888]"
        >
          הוספת שורה
          <Plus className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        type="button"
        onClick={onToggle}
        className="mt-3 flex items-center justify-center gap-1 border-t border-[#F0E8DF] pt-3 text-[13px] text-[#8A7360] hover:text-[#5F4B3B]"
      >
        {expanded ? 'הצגת פחות' : 'לרשימה המלאה'}
        <ArrowLeft className="h-3.5 w-3.5" />
      </button>
    </article>
  )
}

export function RoomNotes({ userId, roomKey, previousRoomKey }: { userId: string; roomKey: string; previousRoomKey?:string }) {
  const legacyKey = `petite-room-notes:${userId}`
  const storageKey = `${legacyKey}:${roomKey}`
  const [expanded, setExpanded] = useState<'self' | 'tasks' | 'measures' | null>(null)
  const [notes, setNotes, syncStatus] = useRoomWorkspace<RoomNotesState>(userId, roomKey, 'notes', storageKey, () => {
    try {
      const raw = localStorage.getItem(storageKey) || (previousRoomKey ? localStorage.getItem(legacyKey+':'+previousRoomKey) : null)
      if (!raw) return EMPTY_NOTES
      const parsed = JSON.parse(raw) as RoomNotesState
      if (!parsed.self || !parsed.tasks || !parsed.measures) return EMPTY_NOTES
      return parsed
    } catch {
      return EMPTY_NOTES
    }
  })


  const updateLine = (key: 'self' | 'measures', index: number, value: string) => {
    setNotes((current) => {
      const next = [...current[key]]
      next[index] = value
      return { ...current, [key]: next }
    })
  }
  const addLine = (key: 'self' | 'measures') =>
    { setExpanded(key); setNotes((current) => ({ ...current, [key]: [...current[key], ''] })) }
  const removeLine = (key: 'self' | 'measures', index: number) =>
    setNotes(current => ({...current, [key]:current[key].filter((_,i)=>i!==index)}))
  const toggleList = (key: 'self' | 'tasks' | 'measures') => setExpanded((open) => (open === key ? null : key))
  const visible = <T,>(key: 'self' | 'tasks' | 'measures', lines: T[]) =>
    expanded === key ? lines : lines.slice(0, COLLAPSED_LINES)

  const lineInput = 'min-w-0 w-full bg-transparent py-2 text-[13px] text-[#4A4540] outline-none placeholder:text-[#B9AEA3]'

  return (
    <section className={`${CARD} px-4 py-7 sm:px-7`}>
      <div className="mb-6 text-center">
        <p dir="ltr" className="text-[10px] tracking-[.27em]">MY ROOM NOTES</p>
        <h2 className="mb-1 text-[27px] font-light text-[#3B302A]">
          הפתקים שלי
        </h2>
        <p className="text-sm text-[#6F655C]">כל הפרטים הקטנים, במקום אחד.</p>
      </div>

      <fieldset disabled={syncStatus==='loading'} className="grid min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-3">
        <NoteCard
          title="מדדתי ושמרתי"
          description="כל המידות של החדר במקום אחד."
          expanded={expanded === 'measures'}
          onToggle={() => toggleList('measures')}
          onAdd={() => addLine('measures')}
        >
          {visible('measures', notes.measures).map((line, index) => (
            <div key={`measure-${index}`} className="flex items-center gap-1 border-b border-[#d8cec4]"><input
              value={line}
              onChange={(event) => updateLine('measures', index, event.target.value)}
              placeholder={MEASURE_PLACEHOLDERS[index] ?? 'מידה נוספת...'}
              className={lineInput}
            /><button type="button" aria-label="מחיקת שורה" onClick={()=>removeLine('measures',index)} className="shrink-0 p-1 text-[#8a7360]"><X className="h-3 w-3"/></button></div>
          ))}
        </NoteCard>

        <NoteCard
          title="עוד רגע קורה"
          description="משימות ודברים שנותרו לביצוע."
          expanded={expanded === 'tasks'}
          onToggle={() => toggleList('tasks')}
          onAdd={() => {
            setExpanded('tasks')
            setNotes((current) => ({
              ...current,
              tasks: [...current.tasks, { id: crypto.randomUUID(), text: '', done: false }],
            }))
          }}
        >
          {visible('tasks', notes.tasks).map((task, index) => (
            <label key={task.id} className="flex items-center gap-2 border-b border-[#F0E8DF] py-1.5">
              <button
                type="button"
                aria-label={task.done ? 'סימון המשימה כלא הושלמה' : 'סימון המשימה כהושלמה'}
                onClick={() =>
                  setNotes((current) => ({
                    ...current,
                    tasks: current.tasks.map((item) => (item.id === task.id ? { ...item, done: !item.done } : item)),
                  }))
                }
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-none border ${
                  task.done ? 'border-[#A08670] bg-[#A08670] text-white' : 'border-[#CDBFB1] bg-white'
                }`}
              >
                {task.done && <Check className="h-3 w-3" />}
              </button>
              <input
                value={task.text}
                onChange={(event) =>
                  setNotes((current) => ({
                    ...current,
                    tasks: current.tasks.map((item) =>
                      item.id === task.id ? { ...item, text: event.target.value } : item,
                    ),
                  }))
                }
                placeholder={TASK_PLACEHOLDERS[index] ?? 'משימה חדשה...'}
                className={`min-w-0 w-full bg-transparent text-[13px] outline-none placeholder:text-[#B9AEA3] ${
                  task.done ? 'text-[#B5A99A] line-through' : 'text-[#4A4540]'
                }`}
              />
              <button type="button" aria-label="מחיקת משימה" onClick={()=>setNotes(current=>({...current,tasks:current.tasks.filter(item=>item.id!==task.id)}))} className="shrink-0 p-1 text-[#8a7360]"><X className="h-3 w-3"/></button>
            </label>
          ))}
        </NoteCard>

        <NoteCard
          title="פתק לעצמי"
          description="רעיונות, מחשבות ודברים שחשוב לזכור."
          expanded={expanded === 'self'}
          onToggle={() => toggleList('self')}
          onAdd={() => addLine('self')}
        >
          {visible('self', notes.self).map((line, index) => (
            <div key={`self-${index}`} className="flex items-center gap-1 border-b border-[#d8cec4]"><input
              value={line}
              onChange={(event) => updateLine('self', index, event.target.value)}
              placeholder={SELF_PLACEHOLDERS[index] ?? 'עוד משהו לזכור...'}
              className={lineInput}
            /><button type="button" aria-label="מחיקת שורה" onClick={()=>removeLine('self',index)} className="shrink-0 p-1 text-[#8a7360]"><X className="h-3 w-3"/></button></div>
          ))}
        </NoteCard>
      </fieldset>
      <button type="button" disabled={syncStatus==='loading'} className="mx-auto mt-3 block text-xs underline" onClick={()=>{try{const raw=localStorage.getItem(legacyKey);if(!raw){alert('אין פתקים ישנים במכשיר');return}if(!confirm('להעתיק את הפתקים הכלליים הישנים לחדר זה, בלי למחוק פתקים קיימים?'))return;const old=JSON.parse(raw) as RoomNotesState;setNotes(current=>({self:[...current.self,...old.self.filter(Boolean)],measures:[...current.measures,...old.measures.filter(Boolean)],tasks:[...current.tasks,...old.tasks.filter(t=>t.text).map(t=>({...t,id:crypto.randomUUID()}))]}))}catch{alert('לא ניתן לטעון את הפתקים הישנים')}}}>ייבוא פתקים ישנים מהמכשיר</button>

      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-[#A39587]">
        {syncStatus === 'saved' ? 'נשמר בחשבון שלכם' : syncStatus === 'loading' ? 'טוען את הפתקים...' : 'נשמר במכשיר בלבד כרגע'}
      </p>
    </section>
  )
}

