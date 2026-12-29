import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { ThemeShoppingCategory } from '../data/themePackages'
import { chosenItems, type ChosenItem } from '../utils/roomChoices'
import { apiFetch } from '../utils/backend'
import { applyMix, fetchMix, mixCategories, type MixChoices, type Shade } from './mix/mix'
import { designUrl, type DesignState } from './mix/useDesign'
import { buildRows, type Choices } from './shopping/model'

export type StoryChoicesSource = {
  userId: string
  roomKey: string
  packageId: string
  categories: ThemeShoppingCategory[]
  shades: Shade[]
  onOpen: (view: 'shopping' | 'mix', step?: string) => void
}
export type RoomChoices = { shade?: Shade; shadeAt?: string; items: ChosenItem[]; /** A visualization the family chose to keep. */ kept: boolean }
const STATUS = { bought: 'סומן כנרכש', owned: 'כבר ברשותכם', chosen: 'נבחר' }

/** Reads without ever writing: opening the story must not create or change a list. Changes still waiting on this device win. */
async function read<T>(userId: string, roomKey: string, kind: 'basket', cacheKey: string): Promise<{ value?: T; at?: string; failed?: boolean }> {
  const local = () => { try { return JSON.parse(localStorage.getItem(cacheKey) || 'null') as T | null } catch { return null } }
  if (localStorage.getItem(cacheKey + ':pending')) { const value = local(); if (value) return { value } }
  const { data, error } = await supabase.from('room_workspace').select('payload, updated_at').eq('user_id', userId).eq('room_key', roomKey).eq('kind', kind).maybeSingle()
  if (error) { const value = local(); return value ? { value } : { failed: true } }
  return data?.payload ? { value: data.payload as T, at: data.updated_at as string | undefined } : { value: local() ?? undefined }
}

export function useRoomChoices({ userId, roomKey, packageId, categories, shades }: Omit<StoryChoicesSource, 'onOpen'>) {
  const [saved, setSaved] = useState<{ basket: Choices; mix?: MixChoices; mixAt?: string; kept: boolean } | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let active = true
    setSaved('loading')
    Promise.all([
      read<Choices>(userId, roomKey, 'basket', `petite-room-basket:${userId}:${roomKey}`),
      fetchMix(userId, roomKey),
    ])
      .then(([basket, mix]) => { if (active) setSaved(basket.failed || mix.failed ? 'failed' : { basket: basket.value || {}, mix: mix.store[packageId]?.saved, mixAt: mix.at, kept: Boolean(mix.store[packageId]?.approved) }) })
      .catch(() => { if (active) setSaved('failed') })
    return () => { active = false }
  }, [userId, roomKey, packageId])
  if (typeof saved === 'string') return saved
  const groups = mixCategories(categories)
  const mixed = new Set(groups.flatMap((g) => { const pick = saved.mix?.[g.key]; return pick && g.options[pick] ? [g.options[pick].name] : [] }))
  const shade = saved.mix?.shade === undefined ? undefined : shades[saved.mix.shade]
  return { kept: saved.kept, shade, shadeAt: shade ? saved.mixAt : undefined, items: chosenItems(buildRows(applyMix(categories, groups, saved.mix, shades), saved.basket), mixed) } satisfies RoomChoices
}

/** One line of the box: opens its details in place, or leads to where the choice is made when there is none yet. */
function Row({ title, text, thumb, onOpen, children }: { title: string; text: string; thumb: ReactNode; onOpen?: () => void; children?: ReactNode }) {
  const line = (
    <>
      {thumb}
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <b aria-hidden="true">←</b>
    </>
  )
  if (onOpen) return <button type="button" className="story-row" onClick={onOpen}>{line}</button>
  return (
    <details className="story-row-open">
      <summary className="story-row">{line}</summary>
      {children}
    </details>
  )
}

export function StoryChoices({ choices, onOpen }: { choices: RoomChoices | 'loading' | 'failed'; onOpen: StoryChoicesSource['onOpen'] }) {
  const shade = typeof choices === 'string' ? undefined : choices.shade
  const firstImage = typeof choices === 'string' ? undefined : choices.items.find((item) => item.image)?.image
  return (
    <div className="story-choices" data-story-choices>
      {choices === 'loading' ? <p role="status">טוענים את הבחירות שלכם…</p> : choices === 'failed' ? <p role="alert">לא הצלחנו לטעון את הבחירות. שום דבר לא השתנה, ואפשר לרענן את העמוד.</p> : (
        <>
          <h3>הבחירות שלי</h3>
          <div className="story-box">
            <Row
              title="הגוונים שלי"
              text={shade ? 'פרטי הגוונים שנבחרו וקוד הצבע' : 'עוד לא שמרתם גוון. לבחירת גוון'}
              thumb={<i style={shade ? { background: shade.hex } : undefined} aria-hidden="true" />}
              onOpen={shade ? undefined : () => onOpen('mix')}
            >
              {shade && (
                <div className="story-choice">
                  <i style={{ background: shade.hex }} aria-hidden="true" />
                  <div>
                    <strong>{shade.name}</strong>
                    <small>{['הקיר המרכזי', shade.code ? 'קוד ' + shade.code : '', 'נבחר ב־Mix & Match', choices.shadeAt ? 'עודכן ' + new Date(choices.shadeAt).toLocaleDateString('he-IL') : ''].filter(Boolean).join(' · ')}</small>
                  </div>
                </div>
              )}
            </Row>
            <Row
              title="הפריטים שבחרתי"
              text={choices.items.length ? 'פריטים, חלופות ותוספות שבחרתם' : 'עוד לא סימנתם פריטים. לרשימת הקניות'}
              thumb={firstImage ? <img src={firstImage} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
              onOpen={choices.items.length ? undefined : () => onOpen('shopping')}
            >
              {choices.items.map((item, i) => (
                <div className="story-choice" key={item.name + i} data-story-choice={item.status}>
                  {item.image ? <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
                  <div>
                    <strong dir="auto">{item.name}</strong>
                    <small>{STATUS[item.status]} · {item.how}</small>
                  </div>
                </div>
              ))}
            </Row>
          </div>
        </>
      )}
    </div>
  )
}

/** The visualization the family kept. A design picture, apart from the real before and after photos. */
export function StoryVisualization({ source, choices }: { source: StoryChoicesSource; choices: RoomChoices | 'loading' | 'failed' }) {
  const kept = typeof choices !== 'string' && choices.kept
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!kept) return
    let off = false
    apiFetch<DesignState>(designUrl(source.roomKey, source.packageId))
      .then((state) => { if (!off) { setUrl(state.approved?.url || ''); setFailed(!state.approved?.url) } })
      .catch(() => { if (!off) setFailed(true) })
    return () => { off = true }
  }, [kept, source.roomKey, source.packageId])
  if (!kept) return null
  return (
    <div className="story-visualization" data-story-visualization>
      <h3>ההדמיה שלי</h3>
      {url ? <img src={url} alt="הדמיית העיצוב בחדר" /> : <p role="status">{failed ? 'לא הצלחנו לטעון את ההדמיה כרגע. היא שמורה, ואפשר לרענן את העמוד.' : 'טוענים את ההדמיה…'}</p>}
      <small>הדמיית העיצוב · אינה תמונת החדר לאחר הביצוע</small>
      <button type="button" className="story-visualization-open" onClick={() => source.onOpen('mix', 'saved')}>לצפייה בהדמיה ולייצוא תמונה</button>
    </div>
  )
}
