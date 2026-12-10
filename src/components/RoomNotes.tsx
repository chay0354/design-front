import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, CalendarDays, Check, Heart, Lock, Pencil, Plus, Ruler } from 'lucide-react'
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

const CARD = 'rounded-[26px] border border-[#EFE6DC] bg-white shadow-[0_6px_24px_rgba(120,95,70,0.07)]'

function NoteCard({
  title,
  icon,
  expanded,
  onToggle,
  onAdd,
  children,
}: {
  title: string
  icon: ReactNode
  expanded: boolean
  onToggle: () => void
  onAdd: () => void
  children: ReactNode
}) {
  return (
    <article className="flex flex-col rounded-2xl border border-[#EFE6DC] bg-[#FDFAF7] p-4">
      <h3 className="mb-3 flex items-center justify-center gap-2 text-[15px] font-medium text-[#3B302A]">
        {icon}
        {title}
      </h3>
      <div className="flex-1 space-y-1">{children}</div>
      {expanded && (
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

export function RoomNotes({ userId, roomKey }: { userId: string; roomKey: string }) {
  const legacyKey = `petite-room-notes:${userId}`
  const storageKey = `${legacyKey}:${roomKey}`
  const [expanded, setExpanded] = useState<'self' | 'tasks' | 'measures' | null>(null)
  const [notes, setNotes] = useState<RoomNotesState>(() => {
    try {
      const raw = localStorage.getItem(storageKey) || localStorage.getItem(legacyKey)
      if (!raw) return EMPTY_NOTES
      const parsed = JSON.parse(raw) as RoomNotesState
      if (!parsed.self || !parsed.tasks || !parsed.measures) return EMPTY_NOTES
      return parsed
    } catch {
      return EMPTY_NOTES
    }
  })

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(notes))
  }, [notes, storageKey])

  const updateLine = (key: 'self' | 'measures', index: number, value: string) => {
    setNotes((current) => {
      const next = [...current[key]]
      next[index] = value
      return { ...current, [key]: next }
    })
  }
  const addLine = (key: 'self' | 'measures') =>
    setNotes((current) => ({ ...current, [key]: [...current[key], ''] }))
  const toggleList = (key: 'self' | 'tasks' | 'measures') => setExpanded((open) => (open === key ? null : key))
  const visible = <T,>(key: 'self' | 'tasks' | 'measures', lines: T[]) =>
    expanded === key ? lines : lines.slice(0, COLLAPSED_LINES)

  const lineInput = 'w-full border-b border-[#F0E8DF] bg-transparent py-2 text-[13px] text-[#4A4540] outline-none placeholder:text-[#B9AEA3]'

  return (
    <section className={`${CARD} px-4 py-7 sm:px-7`}>
      <div className="mb-6 text-center">
        <h2 className="mb-1 flex items-center justify-center gap-2 text-2xl font-medium text-[#3B302A]">
          הפתקים שלי
          <CalendarDays className="h-6 w-6 text-[#A08670]" strokeWidth={1.4} />
        </h2>
        <p className="text-sm text-[#6F655C]">רשימות קצרות, רעיונות וטיפים שימושיים מהנסיון שלי.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <NoteCard
          title="מדדתי ושמרתי"
          icon={<Ruler className="h-5 w-5 text-[#A08670]" strokeWidth={1.4} />}
          expanded={expanded === 'measures'}
          onToggle={() => toggleList('measures')}
          onAdd={() => addLine('measures')}
        >
          {visible('measures', notes.measures).map((line, index) => (
            <input
              key={`measure-${index}`}
              value={line}
              onChange={(event) => updateLine('measures', index, event.target.value)}
              placeholder={MEASURE_PLACEHOLDERS[index] ?? 'מידה נוספת...'}
              className={lineInput}
            />
          ))}
        </NoteCard>

        <NoteCard
          title="עוד רגע קורה"
          icon={<Heart className="h-5 w-5 text-[#A08670]" strokeWidth={1.4} />}
          expanded={expanded === 'tasks'}
          onToggle={() => toggleList('tasks')}
          onAdd={() =>
            setNotes((current) => ({
              ...current,
              tasks: [...current.tasks, { id: crypto.randomUUID(), text: '', done: false }],
            }))
          }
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
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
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
                className={`w-full bg-transparent text-[13px] outline-none placeholder:text-[#B9AEA3] ${
                  task.done ? 'text-[#B5A99A] line-through' : 'text-[#4A4540]'
                }`}
              />
            </label>
          ))}
        </NoteCard>

        <NoteCard
          title="פתק לעצמי"
          icon={<Pencil className="h-5 w-5 text-[#A08670]" strokeWidth={1.4} />}
          expanded={expanded === 'self'}
          onToggle={() => toggleList('self')}
          onAdd={() => addLine('self')}
        >
          {visible('self', notes.self).map((line, index) => (
            <input
              key={`self-${index}`}
              value={line}
              onChange={(event) => updateLine('self', index, event.target.value)}
              placeholder={SELF_PLACEHOLDERS[index] ?? 'עוד משהו לזכור...'}
              className={lineInput}
            />
          ))}
        </NoteCard>
      </div>

      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-[#A39587]">
        <Lock className="h-3.5 w-3.5" />
        נשמר אוטומטית באזור האישי שלכם
      </p>
    </section>
  )
}

