import { useEffect } from 'react'
import { Check, FileUp } from 'lucide-react'
import { cancelUpload, retryUpload, useUploads } from '../utils/uploads'

const mb = (size: number) => (size >= 1048576 ? `${(size / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(size / 1024))}KB`)

/** Uploads in progress, on every admin and studio screen. Shown only while there is something to show. */
export function UploadTray() {
  const tasks = useUploads()
  const open = tasks.some((t) => t.state !== 'done')
  useEffect(() => {
    if (!open) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [open])
  if (!tasks.length) return null
  return (
    <section
      dir="rtl"
      aria-label="העלאות"
      data-upload-tray
      className="fixed inset-x-3 bottom-3 z-[80] max-h-[50dvh] space-y-2 overflow-y-auto border border-[#DCCFBF] bg-[#FFFDF9] p-3 text-[#42372F] shadow-[0_8px_28px_rgba(60,56,52,0.18)] sm:inset-x-auto sm:left-4 sm:w-[340px]"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      {tasks.map((t) => (
        <div key={t.id} data-upload={t.state} className="flex items-start gap-3">
          {t.preview ? (
            <img src={t.preview} alt="" className="h-14 w-14 shrink-0 object-cover" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center bg-[#F3EEE7]"><FileUp className="h-5 w-5 text-[#8A6A52]" /></span>
          )}
          <div className="min-w-0 flex-1 text-[13px] leading-5">
            <p className="truncate" dir="auto">{t.name}</p>
            {t.state === 'uploading' && (
              <>
                <div role="progressbar" aria-label={`העלאת ${t.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.percent} className="my-1 h-1.5 overflow-hidden bg-[#EAE2D8]">
                  <div className="h-full bg-[#82674F] transition-[width]" style={{ width: `${t.percent}%` }} />
                </div>
                <p className="text-[#6F6255]">{t.percent < 100 ? `${t.percent}% מתוך ${mb(t.size)}` : 'מסיים שמירה…'}</p>
              </>
            )}
            {t.state === 'done' && (
              <p className="flex items-center gap-1 text-[#4F6B47]">
                <Check className="h-3.5 w-3.5" /> הועלה · {mb(t.size)} · {(t.ms / 1000).toFixed(1)} שנ׳
              </p>
            )}
            {t.state === 'failed' && (
              <>
                <p role="alert" className="text-[#A05A5A]">{t.error} הקובץ הקודם לא השתנה.</p>
                <div className="mt-1 flex gap-2">
                  <button type="button" onClick={() => retryUpload(t.id)} className="min-h-[40px] bg-[#82674F] px-4 text-white">ניסיון חוזר</button>
                  <button type="button" onClick={() => cancelUpload(t.id)} className="min-h-[40px] border border-[#DCCFBF] px-4">ביטול</button>
                </div>
              </>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
