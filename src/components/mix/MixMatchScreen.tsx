import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { ThemeShoppingCategory } from '../../data/themePackages'
import { sizedImage } from '../../utils/sizedImage'
import type { RoomKid } from '../../utils/rooms'
import { buildRows, isBought, type Choices } from '../shopping/model'
import { applyMix, mixCategories, mixGroups, MixBoard, Visual, type GroupKey, type MixGroup, type Shade } from './mix'
import { useDesign } from './useDesign'
import { RoomStep } from './RoomStep'
import { ResultStep } from './ResultStep'

export type MixStep = 'mix' | 'room' | 'result' | 'saved'

type Props = {
  userId: string
  roomKey: string
  packageId: string
  collection: string
  hero?: string
  kids: RoomKid[]
  categories: ThemeShoppingCategory[]
  shades: Shade[]
  onBack: () => void
  onShopping: () => void
  onStory: () => void
}

/** Mix & Match and Your Room (V9.3): the choices, the room and its visualization, on one screen of the package. */
export function MixMatchScreen({ userId, roomKey, packageId, collection, hero, kids, categories, shades, onBack, onShopping, onStory }: Props) {
  const groups = mixGroups(categories, shades)
  const design = useDesign(userId, roomKey, packageId)
  const { state, pending } = design
  const [params, setParams] = useSearchParams()
  const asked = params.get('step')
  const has = { mix: true, room: true, result: Boolean(state?.result || pending || design.renderError), saved: Boolean(state?.approved) }
  const step: MixStep = asked && asked in has && has[asked as MixStep] ? (asked as MixStep) : 'mix'
  const go = (next: MixStep) =>
    setParams((p) => {
      const q = new URLSearchParams(p)
      if (next === 'mix') q.delete('step')
      else q.set('step', next)
      return q
    })
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  const createImage = () => {
    if(state?.renderAvailable===false){go('room');return}
    go('result')
    void design.render(hero)
  }

  return (
    <main className="yr" dir="rtl" data-mix-screen data-step={step}>
      <button type="button" className="yr-back" onClick={onBack}>
        חזרה לחבילת העיצוב
      </button>
      {!state ? (
        design.loadError ? (
          <div className="yr-load" role="alert">
            <p>{design.loadError}</p>
            <button type="button" className="yr-btn" onClick={() => void design.load()}>
              ניסיון נוסף
            </button>
          </div>
        ) : (
          <p className="yr-load" role="status">
            טוענים את הבחירות שלכם…
          </p>
        )
      ) : step === 'mix' ? (
        <ChoicesStep
          userId={userId}
          roomKey={roomKey}
          collection={collection}
          hero={hero}
          categories={categories}
          shades={shades}
          groups={groups}
          design={design}
          onNext={() => {
            if (state.result?.current) go('result')
            // Only the choices changed and the room is ready: straight to the updated visualization.
            else if (state.result?.sameRoom && !state.missing) createImage()
            else go('room')
          }}
        />
      ) : step === 'room' ? (
        <RoomStep design={design} kids={kids} onCreate={createImage} onChoices={() => go('mix')} />
      ) : (
        <ResultStep
          key={step}
          saved={step === 'saved'}
          design={design}
          groups={groups}
          collection={collection}
          onUpdate={() => (state.missing ? go('room') : createImage())}
          onChoices={() => go('mix')}
          onRoom={() => go('room')}
          onShopping={onShopping}
          onStory={onStory}
          onBack={onBack}
        />
      )}
    </main>
  )
}

type Pick = { group: MixGroup; index: number }

function ChoicesStep({ userId, roomKey, collection, hero, categories, shades, groups, design, onNext }: Omit<Props, 'packageId' | 'kids' | 'onBack' | 'onShopping' | 'onStory'> & { design: ReturnType<typeof useDesign>; groups: MixGroup[]; onNext: () => void }) {
  const choices = design.state!.choices
  const [changed, setChanged] = useState<GroupKey>()
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState<Pick | null>(null)
  // What was already marked as bought or owned, to ask before it is swapped. Read only.
  const [basket, setBasket] = useState<Choices>({})
  const confirmRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let off = false
    void supabase
      .from('room_workspace')
      .select('payload')
      .eq('user_id', userId)
      .eq('room_key', roomKey)
      .eq('kind', 'basket')
      .maybeSingle()
      .then(({ data }) => {
        if (!off && data?.payload) setBasket(data.payload as Choices)
      })
    return () => {
      off = true
    }
  }, [userId, roomKey])
  useEffect(() => confirmRef.current?.focus(), [confirm])

  const boughtName = (group: MixGroup) => {
    const mix = mixCategories(categories)
    const current = group.options[choices[group.key] ?? 0]
    const rows = buildRows(applyMix(categories, mix, choices, shades), basket)
    return rows.find((r) => isBought(r) && (group.key === 'shade' ? r.item.name.includes(current.name) : r.item.name === current.name))?.item.name
  }
  const apply = ({ group, index }: Pick) => {
    setConfirm(null)
    setChanged(group.key)
    setNote(`${group.short} עודכן: ${group.options[index].name}`)
    void design.change({ choices: { ...choices, [group.key]: index } })
  }
  const pick = (group: MixGroup, index: number) => {
    if ((choices[group.key] ?? 0) === index) return
    if (boughtName(group)) setConfirm({ group, index })
    else apply({ group, index })
  }
  const complete = groups.length === 4 && groups.every((g) => g.options.length > 1)

  return (
    <>
      <div className="yr-panel">
        <span className="yr-ey">MIX &amp; MATCH</span>
        <h1>העיצוב שלנו. הבחירה שלכם.</h1>
        <p>נגיעה אישית לעיצוב שבחרנו עבורכם.</p>
      </div>
      {hero && (
        <details className="yr-ref">
          <summary>
            <img src={sizedImage(hero, 300, 70)} alt="" />
            <span>
              <strong>העיצוב המקורי של הסטודיו</strong>
              <small>
                <bdi>{collection}</bdi> · להצצה בקולקציה
              </small>
            </span>
            <b aria-hidden="true">+</b>
          </summary>
          <img className="yr-full" src={sizedImage(hero, 1200, 78)} alt="עיצוב הסטודיו בשלמותו" />
        </details>
      )}
      <h2 className="center">בחרו מה מתאים לכם</h2>
      <div className="yr-explain">
        <p>ארבעת האלמנטים שלפניכם הם אלה שנותנים את הטון בעיצוב החדר. יתר הפריטים נשארים כפי שאצרנו אותם, כדי לשמור על העיצוב השלם וההרמוני של החבילה שלכם.</p>
        <p>אפשר להשאיר את בחירת הסטודיו או לבחור חלופה אחת בכל קטגוריה.</p>
        <p className="yr-box">הבחירות שלכם יקבלו ביטוי בהדמיה של החדר שלכם.</p>
      </div>
      {!complete && (
        <p className="yr-hint" data-mix-empty>
          חלק מהחלופות לחבילה הזאת עדיין בהכנה בסטודיו. בינתיים אפשר לראות את העיצוב בחדר שלכם.
        </p>
      )}
      {groups.map((group) => (
        <fieldset key={group.key} className="yr-group" data-mix-cat={group.key}>
          <legend>{group.label}</legend>
          <div className={`yr-options${group.key === 'shade' ? ' shades' : ''}`}>
            {group.options.map((option, index) => {
              const on = (choices[group.key] ?? 0) === index
              return (
                <button type="button" key={`${option.name}-${index}`} className="yr-option" aria-pressed={on} onClick={() => pick(group, index)}>
                  {on && (
                    <span className="tick" aria-hidden="true">
                      ✓
                    </span>
                  )}
                  <Visual option={option} />
                  <span>{option.name}</span>
                  <small>{index === 0 ? 'בחירת הסטודיו' : on ? 'הבחירה שלכם' : 'חלופת הסטודיו'}</small>
                </button>
              )
            })}
          </div>
          {confirm?.group.key === group.key && (
            <div className="yr-hint yr-confirm" role="alertdialog" aria-label="החלפת פריט שסומן כנרכש" tabIndex={-1} ref={confirmRef} data-mix-confirm>
              <p>סימנתם שהפריט ״{boughtName(group)}״ כבר אצלכם. להחליף אותו בכל זאת ל״{group.options[confirm.index].name}״? הסימון נשמר ויחזור אם תחזרו לבחירה הזאת.</p>
              <button type="button" className="yr-btn" onClick={() => apply(confirm)}>
                כן, להחליף
              </button>
              <button type="button" className="yr-link" onClick={() => setConfirm(null)}>
                להשאיר כמו שהוא
              </button>
            </div>
          )}
        </fieldset>
      ))}
      <hr />
      <h2 className="center">השילוב שלכם</h2>
      <MixBoard groups={groups} choices={choices} changed={changed} />
      <p className="yr-status" role="status">
        {note}
      </p>
      {Object.values(choices).some(Boolean) && (
        <button
          type="button"
          className="yr-link"
          data-mix-reset
          onClick={() => {
            setChanged(undefined)
            setConfirm(null)
            setNote('בחירות הסטודיו שוחזרו.')
            void design.change({ choices: {} })
          }}
        >
          חזרה לבחירת הסטודיו
        </button>
      )}
      <SaveError design={design} />
      <button type="button" className="yr-btn primary" data-mix-next onClick={onNext}>
        {design.state!.result?.current ? 'לצפייה בהדמיה שלי' : 'בואו נראה את העיצוב בחדר שלי'}
      </button>
      {!design.saveError && <p className="yr-fine">הבחירות שלכם נשמרות אוטומטית בחבילה.</p>}
    </>
  )
}

export function SaveError({ design }: { design: ReturnType<typeof useDesign> }) {
  if (!design.saveError) return null
  return (
    <div className="yr-error" role="alert" data-save-error>
      {design.saveError}{' '}
      <button type="button" className="yr-link" onClick={() => void design.flush()}>
        ניסיון נוסף
      </button>
    </div>
  )
}
