import { useEffect, useState } from 'react'
import type { Row } from './shopping/model'
import { buildWorkRows, workFileName, type WorkPlan } from '../utils/workPlan'

type Props = {
  collectionEn: string
  collectionHe: string
  roomTitle: string
  versionLabel: string
  shadeName: string
  shadeCode: string
  shadeHex: string
  palette: { hex: string; label: string }[]
  hero: string
  wall: string
  wallLayout?: string
  rows: Row[]
}

const iOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function WorkPlanPanel(props: Props) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'working' | 'ready' | 'error'>('idle')
  const [file, setFile] = useState<{ url: string; name: string; blob: Blob } | null>(null)
  const [note, setNote] = useState('')
  const rowsKey = `${props.wall}|${props.wallLayout || ''}|${props.shadeName}|${props.shadeCode}|${props.rows.map((row) => `${row.id}:${row.qty}:${row.selected.name}`).join('|')}`

  useEffect(() => () => { if (file?.url) URL.revokeObjectURL(file.url) }, [file?.url])
  useEffect(() => {
    setOpen(false)
    setState('idle')
    setNote('')
    setFile((previous) => {
      if (previous?.url) URL.revokeObjectURL(previous.url)
      return null
    })
  }, [rowsKey])

  const plan = (): WorkPlan => {
    const rows = buildWorkRows(props.rows, props.wall, props.wallLayout)
    return {
      collectionEn: props.collectionEn,
      collectionHe: props.collectionHe,
      roomTitle: props.roomTitle,
      versionLabel: props.versionLabel,
      producedAt: new Date(),
      shadeName: props.shadeName,
      shadeCode: props.shadeCode,
      shadeHex: props.shadeHex,
      palette: props.palette,
      hero: props.hero,
      rows,
      meterPricing: rows.some((row) => row.meter),
    }
  }

  const prepare = async () => {
    setState('working')
    setNote('')
    try {
      const { buildWorkPdf } = await import('../utils/workPdf')
      const blob = await buildWorkPdf(plan())
      if (blob.type !== 'application/pdf' || blob.size < 1000) throw new Error('pdf')
      const name = workFileName(props.collectionEn)
      const url = URL.createObjectURL(blob)
      setFile((previous) => {
        if (previous?.url) URL.revokeObjectURL(previous.url)
        return { url, name, blob }
      })
      setState('ready')
      setOpen(true)
    } catch {
      setState('error')
      setNote('לא הצלחנו להכין את הקובץ. אפשר לנסות שוב.')
    }
  }

  const download = () => {
    if (!file || state !== 'ready') return
    const link = document.createElement('a')
    link.href = file.url
    link.download = file.name
    link.rel = 'noreferrer'
    if (iOS()) link.target = '_blank'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setNote(iOS() ? 'הקובץ נפתח. לשמירה: שיתוף ← שמירה בקבצים.' : 'הקובץ ירד למכשיר.')
  }

  const share = async () => {
    if (!file || state !== 'ready') return
    const payload = new File([file.blob], file.name, { type: 'application/pdf' })
    try {
      if (navigator.canShare?.({ files: [payload] })) {
        await navigator.share({ files: [payload], title: 'הנחיות יישום לבעל המקצוע' })
        setNote('הקובץ נשלח לשיתוף.')
        return
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
    download()
  }

  const rows = buildWorkRows(props.rows, props.wall, props.wallLayout)

  return (
    <section className="implementation" data-work-plan>
      <div className="ey">WORK PLAN</div>
      <h2>מסמך לבעל מקצוע</h2>
      <p>רשימת המשימות מתעדכנת בהתאם לבחירות שלכם. ההתקשרות מול בעל המקצוע עצמאית.</p>
      <button className="cta" type="button" data-work-open onClick={() => (file && state === 'ready' ? setOpen(true) : void prepare())} disabled={state === 'working'}>
        {state === 'working' ? 'מכינים את המסמך…' : 'פתיחת המסמך ←'}
      </button>
      {state === 'error' && (
        <p className="fine" role="alert" data-work-error>
          {note}{' '}
          <button type="button" className="cta" data-work-retry onClick={() => void prepare()}>
            ניסיון חוזר
          </button>
        </p>
      )}
      {open && state === 'ready' && file && (
        <div className="pd-work-preview" data-work-preview>
          <p className="fine" data-work-version>
            {props.versionLabel}
          </p>
          <iframe title="תצוגת מסמך לבעל מקצוע" src={file.url} data-work-frame />
          <ul className="pd-work-rows" data-work-rows>
            {rows.map((row) => (
              <li key={row.type}>
                <strong>{row.type}</strong>
                <span>{row.detail}</span>
                <span>{row.quantity}</span>
                <span>{row.basis}</span>
              </li>
            ))}
          </ul>
          <div className="pd-work-actions">
            <button className="cta" type="button" data-work-download onClick={download}>
              הורדת PDF
            </button>
            <button className="cta" type="button" data-work-share onClick={() => void share()}>
              שיתוף הקובץ
            </button>
            <a className="cta" href={file.url} target="_blank" rel="noreferrer" data-work-open-file>
              פתיחת הקובץ
            </a>
            <button className="cta" type="button" onClick={() => setOpen(false)}>
              סגירה
            </button>
          </div>
          {note && (
            <p className="fine" role="status" data-work-note>
              {note}
            </p>
          )}
          <a className="fine" href={file.url} download={file.name} data-work-file={file.name}>
            {file.name}
          </a>
        </div>
      )}
    </section>
  )
}
