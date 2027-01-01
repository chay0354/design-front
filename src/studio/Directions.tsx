import { useEffect, useState } from 'react'
import { useData } from '../contexts/DataContext'
import { apiFetch } from '../utils/backend'
import { isWallLayout } from '../utils/paint'
import { STYLE_HE } from './curation'
import type { Board } from './model'
import { WORLDS } from './worlds'

type Direction = { id: string; topic?: string; style: string; scale: string; wallLayout: string; materials: string[]; title: string; concept: string; name: string; nameEn: string }
type Answer = { topics?: { topic: string; fits: boolean }[]; directions?: Direction[]; directionsTopic?: string }

/** Choosing a world is enough: its topics and three whole design directions appear at once. */
export function Directions({ b, update }: { b: Board; update: (v: Partial<Board>) => void }) {
  const { colorScales } = useData()
  const [answer, set] = useState<Answer & { key: string }>()
  const { world = '', topic = '', age, gender } = b
  const key = [world, topic, age, gender].join('|')
  useEffect(() => {
    if (!world) return
    let active = true
    apiFetch<Answer>('/api/admin/studio/directions?' + new URLSearchParams({ world, topic, age, gender })).then((r) => { if (active) set({ ...r, key }) }).catch(() => undefined)
    return () => { active = false }
  }, [world, topic, age, gender, key])
  if (!world) return null
  const order = answer?.topics?.length && answer.key.startsWith(world + '|') ? answer.topics : (WORLDS[world] || []).map((t) => ({ topic: t, fits: true }))
  const directions = (answer?.key === key && answer.directions) || []
  const directionsTopic = topic || (answer?.key === key ? answer.directionsTopic : '') || directions[0]?.topic || order[0]?.topic || ''
  return (
    <div className="st-suggest" data-suggest>
      <strong>תתי־נושאים מוצעים ב{world}</strong>
      <div className="st-chips">{order.map((t) => <button type="button" key={t.topic} aria-pressed={topic === t.topic} data-fits={t.fits} onClick={() => update({ topic: t.topic })}>{t.topic}</button>)}</div>
      {order.some((t) => !t.fits) && <small>המודגשים מתאימים יותר לגיל ולמגדר שנבחרו.</small>}
      {!!directions.length && (
        <>
          <strong>כיוונים עיצוביים ל״{directionsTopic}״</strong>
          <div className="st-directions">
            {directions.map((d) => {
              const scale = colorScales.find((s) => s.id === d.scale)
              const on = b.style === d.style && b.scale === d.scale && (!directionsTopic || topic === directionsTopic)
              return (
                <button type="button" key={d.id} aria-pressed={on} data-direction={d.style} onClick={() => update({
                  ...(directionsTopic && !topic ? { topic: directionsTopic } : {}),
                  style: d.style, concept: d.concept,
                  ...(scale ? { scale: d.scale } : {}),
                  ...(isWallLayout(d.wallLayout) ? { wallLayout: d.wallLayout } : {}),
                  // A name the studio already wrote stays.
                  ...(d.name && (!b.name.trim() || b.name === 'חדר חדש') ? { name: d.name, nameEn: b.nameEn?.trim() || d.nameEn } : {}),
                })}>
                  {scale && <span className="st-strip" aria-hidden>{scale.colors.slice(0, 6).map((c) => <i key={c.hex} style={{ background: c.hex }} />)}</span>}
                  <b>{STYLE_HE[d.style] || d.style}{scale ? ' · ' + scale.name : ''}</b>
                  <small>{d.concept}</small>
                  {d.name && <small>שם מוצע: {d.name} / <bdi dir="ltr">{d.nameEn}</bdi></small>}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
