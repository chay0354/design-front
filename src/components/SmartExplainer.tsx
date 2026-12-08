import { useEffect, useRef, useState } from 'react'
import { EditableText } from './EditableText'
import { X } from 'lucide-react'

// Section: "כך חלומות הופכים למציאות" — explainer video with 16:9 cover and fullscreen player.
// Requirements per brief:
// - Keep existing titles/star/lines in the parent Section.
// - Full-bleed 16:9 cover, cropped top/bottom to keep phone centered, sharp corners, 24px gap from star divider.
// - White triangular PLAY icon centered (no circle).
// - On click open fullscreen modal player with original vertical proportions, with sound, starts from 0.
// - After closing, restore scroll position.

const VIDEO_SRC = 'https://yblrhjwqxpbrtxjigbdy.supabase.co/storage/v1/object/public/package-images/site-media/d45f02ee-0648-4d4a-87eb-49ad29ab19a1.mp4'

export function SmartExplainer() {
  const [open, setOpen] = useState(false)
  const scrollYRef = useRef(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const coverRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (open) {
      scrollYRef.current = window.scrollY
      document.documentElement.style.overflow = 'hidden'
      document.body.style.overflow = 'hidden'
    } else {
      document.documentElement.style.overflow = ''
      document.body.style.overflow = ''
      // restore scroll
      window.scrollTo({ top: scrollYRef.current })
    }
    return () => {
      document.documentElement.style.overflow = ''
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <div>
      {/* 16:9 full-bleed cover */}
      <div className="relative left-1/2 w-screen -translate-x-1/2" style={{marginTop: '24px'}}>
        <button
          type="button"
          aria-label="ניגון סרטון ההסבר — כך חלומות הופכים למציאות"
          className="group relative block w-full"
          onClick={() => setOpen(true)}
        >
          {/* We use the video itself as the cover frame, paused at 0, with object-cover to crop top/bottom */}
          <video
            ref={coverRef}
            src={VIDEO_SRC}
            preload="metadata"
            playsInline
            className="block aspect-video w-full object-cover"
            aria-label="תצוגת קאבר של הווידאו"
            onLoadedMetadata={() => {
              const v = coverRef.current
              if (v) {
                try {
                  v.currentTime = 29
                } catch {
                  // ignore
                }
              }
            }}
            onSeeked={() => {
              const v = coverRef.current
              if (v && !v.paused) {
                v.pause()
              }
            }}
          />
          {/* White play triangle (no circle) */}
          <span className="pointer-events-none absolute inset-0 grid place-items-center">
            <svg width="50" height="50" viewBox="0 0 100 100" aria-hidden="true">
              <polygon points="38,30 72,50 38,70" fill="white"/>
            </svg>
          </span>
        </button>
      </div>

      {/* Text under the video */}
      <div className="mx-auto mt-6 max-w-none px-6 text-center sm:px-5" style={{color: '#3C3834'}}>
        <EditableText k="home.smart.afterVideo.h1" as="p" className="text-[18px] leading-[1.6] font-medium">
          {'מהבחירה הראשונה ועד לחדר המעוצב.'}
        </EditableText>
        <EditableText k="home.smart.afterVideo.p" as="p" className="mt-3 text-[16px] leading-[1.6] font-normal">
          {'הכירו את תהליך ההתאמה שלנו וגלו איך הופכים קונספט עיצובי מקצועי לחדר חלומות, בקלות ובקצב שלכם.'}
        </EditableText>
        {/* Extra bottom space of 48px to next section; parent Section has its own padding, so ensure net 48px */}
        <div className="h-12" aria-hidden="true" />
      </div>

      {/* Fullscreen modal player */}
      {open && (
        <div
          role="dialog"
          aria-label="נגן וידאו — כך חלומות הופכים למציאות"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85"
        >
          <button
            type="button"
            aria-label="סגירת הווידאו"
            className="absolute top-4 left-4 z-10 text-white"
            onClick={() => setOpen(false)}
          >
            <X className="h-7 w-7" />
          </button>
          <div className="absolute inset-0 grid place-items-center p-0">
            <video
              ref={videoRef}
              src={VIDEO_SRC}
              controls
              playsInline
              className="max-h-full max-w-full"
              onLoadedMetadata={() => {
                const v = videoRef.current
                if (v) {
                  v.currentTime = 0
                  // start playback with sound (no muted)
                  v.play().catch(() => {/* user will press play */})
                }
              }}
              onEnded={() => setOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export default SmartExplainer
