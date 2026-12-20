import type { PlacementPlan } from '../utils/placement'
import './placement-diagram.css'

export function PlacementDiagram({ plan, activeNames }: { plan: PlacementPlan; activeNames?: string[] }) {
  const items = plan.items.filter(item => !activeNames || activeNames.includes(item.name))
  if (!items.length) return null
  const omitted = items.length !== plan.items.length
  return <section className="pd-placement" dir="rtl">
    <h3>תרשים העמדה על הקיר</h3>
    <p>{plan.widthCm} × {plan.heightCm} ס״מ · {plan.scaled ? 'מידות הקיר כפי שהוגדרו בלוח' : 'שרטוט רעיוני, לא בקנה מידה'}</p>
    <div className="pd-placement-wall" dir="ltr" style={{ aspectRatio: plan.scaled ? plan.widthCm / plan.heightCm : 1.5 }}>
      {items.map((item, i) => <div className="pd-placement-object" key={i} style={{ left: item.x+'%', top: item.y+'%', width: item.w+'%', height: item.h+'%' }}><span>{i+1}</span></div>)}
    </div>
    <ol>{items.map((item, i) => <li key={i}><strong>{item.name} · {item.quantity} יח׳</strong>
      <div>{[item.widthCm ? 'רוחב '+item.widthCm+' ס״מ' : '', item.heightCm ? 'גובה '+item.heightCm+' ס״מ' : ''].filter(Boolean).join(' · ') || 'מידות מוצר לא אומתו'}</div>
      {item.leftCm !== undefined && item.floorCm !== undefined ? <small>מיקום סכמטי: {item.leftCm} ס״מ משמאל, {item.floorCm} ס״מ מתחתית הקיר לתחתית הפריט.</small> : <small>נדרש למדוד ולסמן את המיקום בפועל.</small>}
    </li>)}</ol>
    {omitted && <p>פריטים שהוסרו או הוחלפו אינם מוצגים; יש לתכנן מחדש את מיקום החלופות לפי מידותיהן.</p>}
    <p>זהו תכנון חזותי בלבד, לא תכנית קידוח, חיווט או התקנה. יש לאמת את מידות הקיר, המרווחים, כושר הנשיאה והוראות היצרן בשטח.</p>
  </section>
}
