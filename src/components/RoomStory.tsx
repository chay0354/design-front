import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useRoomWorkspace } from '../utils/useRoomWorkspace'
import { StoryChoices, useRoomChoices, type StoryChoicesSource } from './StoryChoices'
import '../styles/room-story.css'

/**
 * My Room Story (spec 04 + Room Reveal V5): a private, per-room record that survives package changes.
 * Photos live in the private `room-story` bucket under the user's own folder; the record itself in room_workspace (kind 'story').
 * Every saved moment carries the order line it belongs to, so a later package turns earlier moments into "previous chapters"
 * instead of overwriting them. Nothing here is shared automatically.
 */

const BUCKET = 'room-story'
export const STORY_CONSENT_TEXT =
  'אני מאשר/ת ל־Petite Dreams לשתף את תמונות הלפני והאחרי באתר וברשתות החברתיות, ללא שמות או פרטים מזהים.'
const STORY_CONSENT_VERSION = 'story-share-v1'

type StoryPhoto = { path: string; date: string; note: string; uploadedAt: string }
type Chapter = { orderItemId: string; label: string; purchaseDate: string }
type RevealEvent = { id: string; before: StoryPhoto | null; after: StoryPhoto | null; savedAt: string; chapter: Chapter }
type MomentEvent = { id: string; photo: StoryPhoto | null; date: string; note: string; savedAt: string; chapter: Chapter }
type Consent = { revealId: string; photos: string[]; version: string; givenAt: string; revokedAt?: string }
/** A design bought for this room, oldest first: the backbone of the timeline. */
export type StoryDesign = { id: string; at: string; collection: string; ages: string; image: string; archived: boolean; onOpen: () => void }
export type StoryState = {
  draft: { before: StoryPhoto | null; after: StoryPhoto | null; memory: string }
  reveals: RevealEvent[]
  moments: MomentEvent[]
  memories: { chapter: Chapter; text: string; savedAt: string }[]
  consents: Consent[]
}

const EMPTY: StoryState = { draft: { before: null, after: null, memory: '' }, reveals: [], moments: [], memories: [], consents: [] }
const today = () => new Date().toISOString().slice(0, 10)
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
const monthYear = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })

/** Signed links for private photos, cached for the page's life. */
function useSignedUrls(paths: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = paths.filter(Boolean).sort().join('|')
  useEffect(() => {
    const missing = key.split('|').filter((p) => p && !urls[p])
    if (!missing.length) return
    let cancelled = false
    void supabase.storage
      .from(BUCKET)
      .createSignedUrls(missing, 60 * 60)
      .then(({ data }) => {
        if (cancelled || !data) return
        setUrls((prev) => {
          const next = { ...prev }
          for (const row of data) if (row.path && row.signedUrl) next[row.path] = row.signedUrl
          return next
        })
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return urls
}

/** Room Reveal V5: after on the left, before on the right, a thin white divider with a small round handle. Drag, touch or keys. */
export function RevealSlider({ before, after, roomTitle }: { before: string; after: string; roomTitle: string }) {
  const [pos, setPos] = useState(50)
  const [single, setSingle] = useState<'before' | 'after' | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const moveTo = (clientX: number) => {
    const box = frame.current?.getBoundingClientRect()
    if (!box) return
    setPos(Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100)))
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true
    setSingle(null)
    e.currentTarget.setPointerCapture(e.pointerId)
    moveTo(e.clientX)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 4
    if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - step))
    else if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + step))
    else if (e.key === 'Home') setPos(0)
    else if (e.key === 'End') setPos(100)
    else return
    setSingle(null)
    e.preventDefault()
  }
  return (
    <figure className="reveal-polaroid" data-room-reveal>
      <div
        ref={frame}
        className="reveal-frame"
        onPointerDown={onDown}
        onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {/* "After" fills the frame; "before" is clipped to the right of the divider. */}
        <img src={after} alt="החדר אחרי" draggable={false} style={single === 'before' ? { visibility: 'hidden' } : undefined} />
        <img
          src={before}
          alt="החדר לפני"
          draggable={false}
          className="reveal-before"
          style={single ? { clipPath: single === 'before' ? 'none' : 'inset(0 0 0 100%)' } : { clipPath: `inset(0 0 0 ${pos}%)` }}
        />
        {!single && (
          <div
            className="reveal-handle"
            style={{ left: `${pos}%` }}
            role="slider"
            tabIndex={0}
            aria-label="השוואת לפני ואחרי"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pos)}
            onKeyDown={onKey}
          >
            <span aria-hidden="true">‹ ›</span>
          </div>
        )}
      </div>
      <figcaption>
        <small>{roomTitle}</small>
        <strong>אותו חדר. עולם חדש.</strong>
      </figcaption>
      <div className="reveal-modes" role="group" aria-label="תמונה בודדת">
        <button type="button" dir="ltr" aria-pressed={single === 'before'} onClick={() => setSingle(single === 'before' ? null : 'before')}>
          BEFORE
        </button>
        <button type="button" dir="ltr" aria-pressed={single === 'after'} onClick={() => setSingle(single === 'after' ? null : 'after')}>
          AFTER
        </button>
      </div>
    </figure>
  )
}

/** "החלפת תמונה": picks another file for a photo that is already there. */
function ReplacePhoto({ label, busy, onFile, text = 'החלפת תמונה' }: { label: string; busy: boolean; onFile: (file: File) => void; text?: string }) {
  return (
    <label className="story-replace">
      <input
        type="file"
        accept="image/*"
        aria-label={label}
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
      {busy ? 'מעלים…' : text}
    </label>
  )
}

function PhotoTile({
  label,
  he,
  photo,
  url,
  busy,
  onFile,
  onChange,
  onRemove,
  saved = false,
}: {
  label: string
  he: string
  photo: StoryPhoto | null
  url?: string
  busy: boolean
  onFile: (file: File) => void
  onChange?: (patch: Partial<StoryPhoto>) => void
  onRemove: () => void
  /** A photo already saved in the story: the X asks before deleting it. */
  saved?: boolean
}) {
  const remove = () => {
    if (saved && !window.confirm(`למחוק את תמונת ה${he} מהסיפור? שאר הזיכרונות יישמרו.`)) return
    onRemove()
  }
  return (
    <article className="story-tile" data-story-fixed={label.toLowerCase()}>
      <h4 dir="ltr">{label}</h4>
      <span>{he}</span>
      <div className="story-photo-wrap">
        <label className="story-photo">
          {!photo && (
            <input
              type="file"
              accept="image/*"
              aria-label={`העלאת תמונת ${he}`}
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onFile(file)
                e.target.value = ''
              }}
            />
          )}
          {photo && url ? <img alt={`תמונת החדר ${he}`} src={url} /> : null}
          {!photo && (
            <span className="story-empty">
              <b>＋</b>
              {busy ? 'מעלים…' : 'העלאת תמונה'}
            </span>
          )}
        </label>
        {photo && (
          <button type="button" className="story-x" aria-label={`הסרת תמונת ${he}`} onClick={remove}>
            ×
          </button>
        )}
      </div>
      {photo && <ReplacePhoto label={`החלפת תמונת ${he}`} busy={busy} onFile={onFile} />}
      {photo && onChange && (
        <details className="story-photo-details">
          <summary>פרטי התמונה</summary>
          <div className="story-meta">
            <input aria-label={`תאריך ${he}`} type="date" lang="he" value={photo.date} onChange={(e) => onChange({ date: e.target.value })} />
            <small className="story-date-he">{photo.date ? new Date(photo.date).toLocaleDateString('he-IL') : ''}</small>
          </div>
          <textarea
            aria-label={`הערה לתמונת ${he}`}
            placeholder="כיתוב לתמונה (לא חובה)"
            value={photo.note}
            onChange={(e) => onChange({ note: e.target.value })}
          />
        </details>
      )}
    </article>
  )
}

export function RoomStory({
  userId,
  storyKey,
  childName,
  roomTitle,
  chapter,
  open,
  source,
  designs,
}: {
  userId: string
  storyKey: string
  childName: string
  roomTitle: string
  chapter: Chapter
  open: boolean
  source: StoryChoicesSource
  designs: StoryDesign[]
}) {
  const choices = useRoomChoices(source)
  const [withChoices, setWithChoices] = useState(false)
  const [story, setStory, syncStatus] = useRoomWorkspace<StoryState>(userId, storyKey, 'story', `pd-story:${userId}:${storyKey}`, () => EMPTY)
  const state: StoryState = { ...EMPTY, ...story, draft: { ...EMPTY.draft, ...(story?.draft || {}) } }
  const [busy, setBusy] = useState<string>('')
  const [result, setResult] = useState('')
  const [showReveal, setShowReveal] = useState<string | null>(null)
  const [momentDraft, setMomentDraft] = useState<{ photo: StoryPhoto | null; date: string; note: string } | null>(null)

  const allPaths = [
    state.draft.before?.path,
    state.draft.after?.path,
    momentDraft?.photo?.path,
    ...state.reveals.flatMap((r) => [r.before?.path, r.after?.path]),
    ...state.moments.map((m) => m.photo?.path),
  ].filter((p): p is string => Boolean(p))
  const urls = useSignedUrls(allPaths)

  const upload = async (file: File, slot: string): Promise<StoryPhoto | null> => {
    if (!file.type.startsWith('image/')) {
      setResult('אפשר להעלות קובצי תמונה בלבד.')
      return null
    }
    if (file.size > 12 * 1024 * 1024) {
      setResult('התמונה גדולה מדי (עד 12MB).')
      return null
    }
    setBusy(slot)
    setResult('')
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
    const path = `${userId}/${storyKey.replace(/[^\w-]/g, '_')}/${uid()}.${ext}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
    setBusy('')
    if (error) {
      setResult('העלאת התמונה לא הצליחה. כדאי לנסות שוב.')
      return null
    }
    return { path, date: today(), note: '', uploadedAt: new Date().toISOString() }
  }
  const removeObject = (path?: string) => {
    if (path) void supabase.storage.from(BUCKET).remove([path])
  }

  const setDraft = (patch: Partial<StoryState['draft']>) => setStory((prev) => ({ ...EMPTY, ...prev, draft: { ...EMPTY.draft, ...(prev?.draft || {}), ...patch } }))

  const save = () => {
    const { before, after, memory } = state.draft
    if ((before && !after) || (!before && after)) {
      setResult('כדי לשמור את השינוי צריך תמונת לפני ותמונת אחרי.')
      return
    }
    if (!before && !after && !memory.trim()) {
      setResult('עוד לא נוסף תוכן לשמירה.')
      return
    }
    const savedAt = new Date().toISOString()
    setStory((prev) => {
      const base = { ...EMPTY, ...prev }
      return {
        ...base,
        reveals: before && after ? [...base.reveals, { id: uid(), before, after, savedAt, chapter }] : base.reveals,
        memories: memory.trim() ? [...base.memories, { chapter, text: memory.trim(), savedAt }] : base.memories,
        draft: { ...EMPTY.draft },
      }
    })
    setResult('הזיכרונות נשמרו בסיפור של החדר.')
  }

  const saveMoment = () => {
    if (!momentDraft || (!momentDraft.photo && !momentDraft.note.trim())) return
    const savedAt = new Date().toISOString()
    setStory((prev) => {
      const base = { ...EMPTY, ...prev }
      return { ...base, moments: [...base.moments, { id: uid(), photo: momentDraft.photo, date: momentDraft.date || today(), note: momentDraft.note.trim(), savedAt, chapter }] }
    })
    setMomentDraft(null)
    setResult('הרגע נשמר בציר הזמן.')
  }

  const deleteReveal = (id: string) => {
    const reveal = state.reveals.find((r) => r.id === id)
    if (!reveal || !window.confirm('למחוק את תמונות הלפני והאחרי מהסיפור?')) return
    removeObject(reveal.before?.path)
    removeObject(reveal.after?.path)
    setStory((prev) => {
      const base = { ...EMPTY, ...prev }
      return {
        ...base,
        reveals: base.reveals.filter((r) => r.id !== id),
        consents: base.consents.map((c) => (c.revealId === id && !c.revokedAt ? { ...c, revokedAt: new Date().toISOString() } : c)),
      }
    })
  }
  // One photo of a saved pair: removing it keeps the event and every other memory; an upload area takes its place.
  const setRevealPhoto = (id: string, side: 'before' | 'after', photo: StoryPhoto | null) => {
    const reveal = state.reveals.find((r) => r.id === id)
    if (!reveal) return
    removeObject(reveal[side]?.path)
    setStory((prev) => {
      const base = { ...EMPTY, ...prev }
      return { ...base, reveals: base.reveals.map((r) => (r.id === id ? { ...r, [side]: photo } : r)) }
    })
    if (showReveal === id) setShowReveal(null)
  }
  const setMomentPhoto = async (moment: MomentEvent, file: File) => {
    const photo = await upload(file, moment.id)
    if (!photo) return
    removeObject(moment.photo?.path)
    setStory((prev) => ({ ...EMPTY, ...prev, moments: (prev?.moments || []).map((m) => (m.id === moment.id ? { ...m, photo } : m)) }))
  }
  const removeMomentPhoto = (id: string) => {
    const moment = state.moments.find((m) => m.id === id)
    if (!moment?.photo || !window.confirm('למחוק את התמונה מהרגע? הכיתוב יישמר.')) return
    removeObject(moment.photo.path)
    setStory((prev) => ({ ...EMPTY, ...prev, moments: (prev?.moments || []).map((m) => (m.id === id ? { ...m, photo: null } : m)) }))
  }
  const deleteMoment = (id: string) => {
    const moment = state.moments.find((m) => m.id === id)
    if (!moment || !window.confirm('למחוק את הרגע הזה מהסיפור?')) return
    removeObject(moment.photo?.path)
    setStory((prev) => ({ ...EMPTY, ...prev, moments: (prev?.moments || []).filter((m) => m.id !== id) }))
  }

  // Consent is per before/after pair, never pre-checked; new photos mean a new pair and a new consent.
  const latestReveal = [...state.reveals].reverse().find((r) => r.chapter.orderItemId === chapter.orderItemId && r.before && r.after)
  const pairPaths = latestReveal ? [latestReveal.before!.path, latestReveal.after!.path] : []
  const coversPair = (c: Consent) => c.photos.length === 2 && c.photos.every((p, i) => p === pairPaths[i])
  const activeConsent = latestReveal ? state.consents.find((c) => c.revealId === latestReveal.id && !c.revokedAt && coversPair(c)) : undefined
  // Photos changed after an earlier consent: it does not carry over to the new photos (and is not withdrawn by itself).
  const staleConsent = latestReveal && !activeConsent ? state.consents.some((c) => c.revealId === latestReveal.id && !c.revokedAt) : false
  const toggleConsent = (checked: boolean) => {
    if (!latestReveal) return
    const now = new Date().toISOString()
    setStory((prev) => {
      const base = { ...EMPTY, ...prev }
      return checked
        ? { ...base, consents: [...base.consents, { revealId: latestReveal.id, photos: pairPaths, version: STORY_CONSENT_VERSION, givenAt: now }] }
        : { ...base, consents: base.consents.map((c) => (c.revealId === latestReveal.id && !c.revokedAt && coversPair(c) ? { ...c, revokedAt: now } : c)) }
    })
  }

  // Timeline: old to new, by the real date of each saved moment.
  type Item = { kind: 'reveal'; at: string; reveal: RevealEvent } | { kind: 'moment'; at: string; moment: MomentEvent } | { kind: 'memory'; at: string; text: string; chapter: Chapter }
  const items: Item[] = [
    ...state.reveals.map((reveal) => ({ kind: 'reveal' as const, at: reveal.savedAt, reveal })),
    ...state.moments.map((moment) => ({ kind: 'moment' as const, at: moment.date || moment.savedAt, moment })),
    ...state.memories.map((m) => ({ kind: 'memory' as const, at: m.savedAt, text: m.text, chapter: m.chapter })),
  ].sort((a, b) => a.at.localeCompare(b.at))
  const chapterOf = (item: Item) => (item.kind === 'reveal' ? item.reveal.chapter : item.kind === 'moment' ? item.moment.chapter : item.chapter)
  const current = items.filter((item) => chapterOf(item).orderItemId === chapter.orderItemId)
  const previous = new Map<string, { chapter: Chapter; items: Item[] }>()
  for (const item of items) {
    const ch = chapterOf(item)
    if (ch.orderItemId === chapter.orderItemId) continue
    const group = previous.get(ch.orderItemId) || { chapter: ch, items: [] }
    group.items.push(item)
    previous.set(ch.orderItemId, group)
  }

  const [album, setAlbum] = useState<{ state: 'idle' | 'working' | 'ready' | 'error'; url?: string; name?: string }>({ state: 'idle' })
  useEffect(() => () => { if (album.url) URL.revokeObjectURL(album.url) }, [album.url])
  const exportPdf = async () => {
    setAlbum({ state: 'working' })
    try {
      const { buildStoryAlbum } = await import('../utils/storyAlbum')
      type Block = import('../utils/storyAlbum').AlbumBlock
      const toBlocks = (list: Item[]): Block[] =>
        list.flatMap((item): Block[] => {
          if (item.kind === 'reveal') {
            const r = item.reveal
            return [{ kind: 'pair', date: r.savedAt, before: r.before ? urls[r.before.path] : undefined, after: r.after ? urls[r.after.path] : undefined }]
          }
          if (item.kind === 'moment') {
            const m = item.moment
            if (m.photo && urls[m.photo.path]) return [{ kind: 'photo', date: m.date || m.savedAt, url: urls[m.photo.path], note: m.note }]
            return m.note ? [{ kind: 'text', date: m.date || m.savedAt, text: m.note }] : []
          }
          return [{ kind: 'text', date: item.at, text: item.text }]
        })
      const chosen = withChoices && typeof choices === 'object' ? choices : null
      const lines = chosen ? [chosen.shade && `הגוון שלי: ${[chosen.shade.name, chosen.shade.code].filter(Boolean).join(' · ')}`, ...chosen.items.map((x) => x.name + (x.status === 'bought' ? ' (סומן כנרכש)' : ''))].filter((x): x is string => Boolean(x)) : []
      const blocks: Block[] = [
        ...(lines.length ? [{ kind: 'heading' as const, text: 'הבחירות שלי', sub: chapter.label }, { kind: 'text' as const, date: new Date().toISOString(), text: lines.join('\n') }] : []),
        ...(current.length ? [{ kind: 'heading' as const, text: childName ? `החדר של ${childName} היום` : 'החדר היום', sub: chapter.label }] : []),
        ...toBlocks(current),
        ...[...previous.values()].flatMap(({ chapter: ch, items: chItems }) => [
          { kind: 'heading' as const, text: 'פרק קודם', sub: [ch.label, ch.purchaseDate ? new Date(ch.purchaseDate).getFullYear() : ''].filter(Boolean).join(' · ') },
          ...toBlocks(chItems),
        ]),
      ]
      const blob = await buildStoryAlbum(roomTitle, blocks)
      const name = `my-room-story-${new Date().toISOString().slice(0, 10)}.pdf`
      const url = URL.createObjectURL(blob)
      setAlbum({ state: 'ready', url, name })
      // Desktop and Android save it right away; on iPhone the link below opens it (Share → Save to Files).
      const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      if (!iOS) {
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
      }
    } catch {
      setAlbum({ state: 'error' })
    }
  }

  const renderItem = (item: Item) => {
    if (item.kind === 'reveal') {
      const r = item.reveal
      const before = r.before ? urls[r.before.path] : undefined
      const after = r.after ? urls[r.after.path] : undefined
      const complete = Boolean(r.before && r.after && before && after)
      return (
        <article className="story-event" key={r.id} data-story-event="reveal">
          <time>{monthYear(r.savedAt)}</time>
          <h4 dir="ltr">Room Reveal</h4>
          <p className="story-event-sub">הקסם שבשינוי</p>
          {showReveal === r.id && complete ? (
            <>
              <RevealSlider before={before!} after={after!} roomTitle={roomTitle} />
              <p className="reveal-hint">גררו את הסמן כדי לגלות את השינוי</p>
            </>
          ) : (
            <div className="story-pair story-pair-saved">
              <PhotoTile
                saved
                label="Before"
                he="לפני"
                photo={r.before}
                url={before}
                busy={busy === `${r.id}:before`}
                onFile={async (file) => {
                  const photo = await upload(file, `${r.id}:before`)
                  if (photo) setRevealPhoto(r.id, 'before', photo)
                }}
                onRemove={() => setRevealPhoto(r.id, 'before', null)}
              />
              <PhotoTile
                saved
                label="After"
                he="אחרי"
                photo={r.after}
                url={after}
                busy={busy === `${r.id}:after`}
                onFile={async (file) => {
                  const photo = await upload(file, `${r.id}:after`)
                  if (photo) setRevealPhoto(r.id, 'after', photo)
                }}
                onRemove={() => setRevealPhoto(r.id, 'after', null)}
              />
            </div>
          )}
          <div className="story-event-actions">
            {complete ? (
              <button type="button" className="story-link" onClick={() => setShowReveal(showReveal === r.id ? null : r.id)}>
                {showReveal === r.id ? 'סגירת ההשוואה' : 'להצגת השינוי ←'}
              </button>
            ) : (
              <small className="story-note">ההשוואה תוצג כשיהיו תמונת לפני ותמונת אחרי.</small>
            )}
            <button type="button" className="story-delete" onClick={() => deleteReveal(r.id)}>
              מחיקת האירוע
            </button>
          </div>
        </article>
      )
    }
    if (item.kind === 'moment') {
      const m = item.moment
      return (
        <article className="story-event" key={m.id} data-story-event="moment">
          <time>{new Date(m.date || m.savedAt).toLocaleDateString('he-IL')}</time>
          {m.photo && urls[m.photo.path] && (
            <div className="story-photo-wrap">
              <img className="story-event-photo" src={urls[m.photo.path]} alt="רגע מהחדר" />
              <button type="button" className="story-x" aria-label="הסרת תמונת הרגע" onClick={() => removeMomentPhoto(m.id)}>
                ×
              </button>
            </div>
          )}
          <ReplacePhoto
            label={m.photo ? 'החלפת תמונת הרגע' : 'הוספת תמונה לרגע'}
            text={m.photo ? 'החלפת תמונה' : 'הוספת תמונה'}
            busy={busy === m.id}
            onFile={(file) => void setMomentPhoto(m, file)}
          />
          {m.note && <p>{m.note}</p>}
          <button type="button" className="story-delete" onClick={() => deleteMoment(m.id)}>
            מחיקה
          </button>
        </article>
      )
    }
    return (
      <article className="story-event" key={`${item.at}-memory`} data-story-event="memory">
        <time>{new Date(item.at).toLocaleDateString('he-IL')}</time>
        <p className="story-memory-text">{item.text}</p>
      </article>
    )
  }

  if (!open) return null
  return (
    <section className="room-story" id="my-room-story" data-room-story>
      <div className="story-intro">
        <h2 className="story-title" dir="ltr">
          My Room Story
        </h2>
        <h3>{childName ? `כל הפרטים שעושים את החדר של ${childName}` : 'כל הפרטים שעושים את החדר'}</h3>
        <p>
          הבחירות, הגוונים, הפריטים וההחלטות העיצוביות שלכם, במקום אחד.
          <br />
          תמיד נוח לחזור, להיזכר ולהתחדש.
        </p>
      </div>

      <StoryChoices choices={choices} onOpen={source.onOpen} />

      {(designs.length > 0 || current.length > 0) && (
        <>
          <h3 className="story-years">החדר לאורך השנים</h3>
          <div className="story-timeline-saved">
            {designs.map((design, index) => (
              <article className="story-event" key={design.id} data-story-design={design.archived ? 'archived' : 'active'}>
                <time>{monthYear(design.at)}</time>
                <p className="story-event-sub">{index === 0 ? 'העיצוב הראשון' : 'החדר מתחדש'}</p>
                {design.image && <img className="story-design-photo" src={design.image} alt="" loading="lazy" />}
                <p className="story-design-line">
                  <bdi>{design.collection}</bdi> · {design.ages}
                </p>
                <button type="button" className="story-link" onClick={design.onOpen}>
                  {design.archived ? 'לחבילה בארכיון ←' : 'לחבילת העיצוב ←'}
                </button>
              </article>
            ))}
            {current.map(renderItem)}
          </div>
        </>
      )}

      <div className="story-chapter-head">
        <h3>{childName ? `החדר של ${childName} היום` : 'החדר היום'}</h3>
        <p>
          <strong>שתפו אותנו בקסם שבשינוי.</strong> העלו תמונה מהחדר לפני השינוי ותמונה אחרי, ככל האפשר מאותה זווית.
        </p>
      </div>
      <div className="story-pair">
        <PhotoTile
          label="Before"
          he="לפני"
          photo={state.draft.before}
          url={state.draft.before ? urls[state.draft.before.path] : undefined}
          busy={busy === 'before'}
          onFile={async (file) => {
            const photo = await upload(file, 'before')
            if (photo) {
              removeObject(state.draft.before?.path)
              setDraft({ before: photo })
            }
          }}
          onChange={(patch) => state.draft.before && setDraft({ before: { ...state.draft.before, ...patch } })}
          onRemove={() => {
            removeObject(state.draft.before?.path)
            setDraft({ before: null })
          }}
        />
        <PhotoTile
          label="After"
          he="אחרי"
          photo={state.draft.after}
          url={state.draft.after ? urls[state.draft.after.path] : undefined}
          busy={busy === 'after'}
          onFile={async (file) => {
            const photo = await upload(file, 'after')
            if (photo) {
              removeObject(state.draft.after?.path)
              setDraft({ after: photo })
            }
          }}
          onChange={(patch) => state.draft.after && setDraft({ after: { ...state.draft.after, ...patch } })}
          onRemove={() => {
            removeObject(state.draft.after?.path)
            setDraft({ after: null })
          }}
        />
      </div>
      {state.draft.before && state.draft.after && urls[state.draft.before.path] && urls[state.draft.after.path] && (
        <div className="story-preview">
          <RevealSlider before={urls[state.draft.before.path]} after={urls[state.draft.after.path]} roomTitle={roomTitle} />
        </div>
      )}

      <details className="story-memory">
        <summary>+ הוספת זיכרון קטן מהתקופה</summary>
        <textarea
          aria-label="זיכרון מהתקופה"
          placeholder="משהו קטן שתרצו לזכור מהחדר הזה (לא חובה)"
          value={state.draft.memory}
          onChange={(e) => setDraft({ memory: e.target.value })}
        />
      </details>

      <div className="story-timeline">
        {momentDraft ? (
          <div className="story-stage">
            <div className="story-photo-wrap">
            <label className="story-photo">
              <input
                type="file"
                accept="image/*"
                aria-label="העלאת תמונה לרגע"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  const photo = await upload(file, 'moment')
                  if (photo) {
                    removeObject(momentDraft.photo?.path)
                    setMomentDraft((d) => (d ? { ...d, photo } : d))
                  }
                }}
              />
              {momentDraft.photo && urls[momentDraft.photo.path] ? (
                <img alt="רגע מהחדר" src={urls[momentDraft.photo.path]} />
              ) : (
                <span className="story-empty">
                  <b>＋</b>
                  {busy === 'moment' ? 'מעלים…' : 'תמונה'}
                </span>
              )}
            </label>
            {momentDraft.photo && (
              <button
                type="button"
                className="story-x"
                aria-label="הסרת תמונת הרגע"
                onClick={() => {
                  removeObject(momentDraft.photo?.path)
                  setMomentDraft({ ...momentDraft, photo: null })
                }}
              >
                ×
              </button>
            )}
            </div>
            <div className="story-stage-fields">
              <input type="date" lang="he" aria-label="תאריך הרגע" value={momentDraft.date} onChange={(e) => setMomentDraft({ ...momentDraft, date: e.target.value })} />
              <textarea aria-label="תיאור הרגע" placeholder="מה קרה בחדר? (לא חובה)" value={momentDraft.note} onChange={(e) => setMomentDraft({ ...momentDraft, note: e.target.value })} />
              <div className="story-stage-buttons">
                <button type="button" className="story-link" onClick={saveMoment} disabled={!momentDraft.photo && !momentDraft.note.trim()}>
                  שמירת הרגע
                </button>
                <button
                  type="button"
                  className="story-delete"
                  onClick={() => {
                    removeObject(momentDraft.photo?.path)
                    setMomentDraft(null)
                  }}
                >
                  ביטול
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button className="story-add" type="button" onClick={() => setMomentDraft({ photo: null, date: today(), note: '' })}>
            + הוספת תמונה או רגע נוסף
          </button>
        )}
      </div>

      <div className="story-share">
        <h3>החדר שלכם יכול להעניק השראה לאחרים</h3>
        <p>נשמח לראות איך העיצוב שלכם קיבל חיים.</p>
        <label className="story-check">
          <input type="checkbox" checked={Boolean(activeConsent)} disabled={!latestReveal} onChange={(e) => toggleConsent(e.target.checked)} data-story-consent />
          <span>{STORY_CONSENT_TEXT}</span>
        </label>
        <small>לשיתוף, יש לבחור תמונות של החדר בלבד, ללא ילדים או פרטים מזהים. אפשר לבטל את ההסכמה.</small>
        {!latestReveal && <small className="story-consent-status">ההסכמה זמינה אחרי שמירת זוג תמונות לפני ואחרי.</small>}
        {staleConsent && <small className="story-consent-status">התמונות הוחלפו. כדי לשתף את הזוג החדש יש לאשר מחדש.</small>}
        {activeConsent && (
          <small className="story-consent-status">ההסכמה נשמרה ב־{new Date(activeConsent.givenAt).toLocaleDateString('he-IL')}. אפשר לבטל בכל עת.</small>
        )}
      </div>

      <div className="story-actions">
        <button type="button" className="story-primary" onClick={save} disabled={Boolean(busy)}>
          שמירת הזיכרונות
        </button>
        {typeof choices === 'object' && (choices.shade || choices.items.length > 0) && (
          <label className="story-check">
            <input type="checkbox" checked={withChoices} onChange={(e) => setWithChoices(e.target.checked)} />
            <span>לצרף לאלבום את הגוונים והפריטים שבחרתי</span>
          </label>
        )}
        <button type="button" className="story-secondary" onClick={() => void exportPdf()} disabled={album.state === 'working'} data-story-pdf>
          {album.state === 'working' ? 'מכינים את הקובץ…' : 'שמירת התיעוד כ־PDF'}
        </button>
        {album.state === 'ready' && album.url && (
          <a className="story-pdf-ready" href={album.url} download={album.name} target="_blank" rel="noreferrer" data-story-pdf-ready>
            הקובץ מוכן - לפתיחה ושמירה ←
          </a>
        )}
        {album.state === 'error' && <p className="story-result" role="alert">לא הצלחנו להכין את הקובץ. כדאי לנסות שוב.</p>}
        <p className="story-result" role="status">
          {result || (syncStatus === 'local' ? 'נשמר במכשיר. הסנכרון לחשבון יתבצע כשהחיבור יחזור.' : '')}
        </p>
      </div>

      {previous.size > 0 && (
        <div className="story-history">
          <h3>פרקים קודמים</h3>
          <p>{childName ? `כל חדר הוא חלק מהסיפור של ${childName}.` : 'כל חדר הוא חלק מהסיפור.'}</p>
          {[...previous.values()].map(({ chapter: ch, items: chItems }) => (
            <details className="story-past" key={ch.orderItemId}>
              <summary>
                <div className="story-age">{new Date(ch.purchaseDate || chItems[0].at).getFullYear()}</div>
                <div>
                  <strong>{ch.label}</strong>
                  <small>{chItems.length} רגעים שמורים</small>
                </div>
                <span className="story-arrow">‹</span>
              </summary>
              <div className="story-past-items">{chItems.map(renderItem)}</div>
            </details>
          ))}
        </div>
      )}
    </section>
  )
}
