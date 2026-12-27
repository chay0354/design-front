import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { ThemeShoppingCategory } from '../data/themePackages'
import { chosenItems, type ChosenItem } from '../utils/roomChoices'
import { applyMix, mixCategories, type MixChoices, type Shade } from './mix/MixMatchV7'
import { buildRows, type Choices } from './shopping/model'

export type StoryChoicesSource = {
  userId: string
  roomKey: string
  packageId: string
  categories: ThemeShoppingCategory[]
  shades: Shade[]
  onOpen: (view: 'shopping' | 'mix') => void
}
export type RoomChoices = { shade?: Shade; shadeAt?: string; items: ChosenItem[] }
type MixStore = Record<string, { saved?: MixChoices }>
const STATUS = { bought: 'סומן כנרכש', owned: 'כבר ברשותכם', chosen: 'נבחר' }

/** Reads without ever writing: opening the story must not create or change a list. Changes still waiting on this device win. */
async function read<T>(userId: string, roomKey: string, kind: 'basket' | 'mix', cacheKey: string): Promise<{ value?: T; at?: string; failed?: boolean }> {
  const local = () => { try { return JSON.parse(localStorage.getItem(cacheKey) || 'null') as T | null } catch { return null } }
  if (localStorage.getItem(cacheKey + ':pending')) { const value = local(); if (value) return { value } }
  const { data, error } = await supabase.from('room_workspace').select('payload, updated_at').eq('user_id', userId).eq('room_key', roomKey).eq('kind', kind).maybeSingle()
  if (error) { const value = local(); return value ? { value } : { failed: true } }
  return data?.payload ? { value: data.payload as T, at: data.updated_at as string | undefined } : { value: local() ?? undefined }
}

export function useRoomChoices({ userId, roomKey, packageId, categories, shades }: Omit<StoryChoicesSource, 'onOpen'>) {
  const [saved, setSaved] = useState<{ basket: Choices; mix?: MixChoices; mixAt?: string } | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let active = true
    setSaved('loading')
    Promise.all([
      read<Choices>(userId, roomKey, 'basket', `petite-room-basket:${userId}:${roomKey}`),
      read<MixStore>(userId, roomKey, 'mix', `pd-mix:${userId}:${roomKey}`),
    ])
      .then(([basket, mix]) => { if (active) setSaved(basket.failed || mix.failed ? 'failed' : { basket: basket.value || {}, mix: mix.value?.[packageId]?.saved, mixAt: mix.at }) })
      .catch(() => { if (active) setSaved('failed') })
    return () => { active = false }
  }, [userId, roomKey, packageId])
  if (typeof saved === 'string') return saved
  const groups = mixCategories(categories)
  const mixed = new Set(groups.flatMap((g) => { const pick = saved.mix?.[g.key]; return pick && g.options[pick] ? [g.options[pick].name] : [] }))
  const shade = saved.mix?.shade === undefined ? undefined : shades[saved.mix.shade]
  return { shade, shadeAt: shade ? saved.mixAt : undefined, items: chosenItems(buildRows(applyMix(categories, groups, saved.mix), saved.basket), mixed) } satisfies RoomChoices
}

export function StoryChoices({ choices, onOpen }: { choices: RoomChoices | 'loading' | 'failed'; onOpen: StoryChoicesSource['onOpen'] }) {
  return (
    <div className="story-choices" data-story-choices>
      {choices === 'loading' ? <p role="status">טוענים את הבחירות שלכם…</p> : choices === 'failed' ? <p role="alert">לא הצלחנו לטעון את הבחירות. שום דבר לא השתנה, ואפשר לרענן את העמוד.</p> : (
        <>
          <h3>הגוונים שלי</h3>
          {choices.shade ? (
            <div className="story-choice">
              <i style={{ background: choices.shade.hex }} aria-hidden="true" />
              <div>
                <strong>{choices.shade.name}</strong>
                <small>{['הקיר המרכזי', choices.shade.code ? 'קוד ' + choices.shade.code : '', 'נבחר ב־Mix & Match', choices.shadeAt ? 'עודכן ' + new Date(choices.shadeAt).toLocaleDateString('he-IL') : ''].filter(Boolean).join(' · ')}</small>
              </div>
            </div>
          ) : (
            <p>עוד לא שמרתם גוון. <button type="button" className="story-link" onClick={() => onOpen('mix')}>לבחירת גוון ←</button></p>
          )}
          <h3>הפריטים שבחרתי</h3>
          {choices.items.length ? (
            <>
              <p>פריטים, חלופות ותוספות שבחרתם</p>
              {choices.items.map((item, i) => (
                <div className="story-choice" key={item.name + i} data-story-choice={item.status}>
                  {item.image ? <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
                  <div>
                    <strong dir="auto">{item.name}</strong>
                    <small>{STATUS[item.status]} · {item.how}</small>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <p>כאן יופיעו פריטים שסימנתם או החלפתם. <button type="button" className="story-link" onClick={() => onOpen('shopping')}>לרשימת הקניות ←</button></p>
          )}
        </>
      )}
    </div>
  )
}
