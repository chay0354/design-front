import { useNavigate } from 'react-router-dom'
import type { ApplicationGuide } from '../utils/guideVideos'
import { packagePath, type AccountRoom } from '../utils/rooms'

const IMAGES = ['/assets/qa3/toolkit-checklist.webp', '/assets/qa3/toolkit-styled-corners.webp', '/assets/qa3/toolkit-focal-wall.webp']
const BY_GUIDE: Record<string, string> = {
  checklist: IMAGES[0],
  corners: IMAGES[1],
  'center-wall': IMAGES[2],
}

/** The implementation guides, as rows: used by the personal area (guides of my rooms) and by the page that gathers all of them. */
export function ToolkitGuides({ guides, rooms, corners, entitled = true }: { guides: ApplicationGuide[]; rooms: AccountRoom[]; corners: boolean; entitled?: boolean }) {
  const navigate = useNavigate()
  const checklistRooms = rooms.filter((room) => room.roomId)
  return guides.map((guide, index) => {
    const hasBody = Boolean(guide.body?.trim())
    const ready = guide.id === 'center-wall' || hasBody || (guide.id === 'corners' && corners)
    return (
      <article className="article" style={{ flexDirection: 'row-reverse' }} key={guide.id} data-toolkit-guide={guide.id}>
        <img alt="" src={BY_GUIDE[guide.id] || guide.image || IMAGES[index % IMAGES.length]} />
        <div className="copy">
          <h3>{guide.title}</h3>
          <p>{guide.subtitle}</p>
          {!entitled ? (
            <p className="soon">נפתח באזור האישי עם רכישת חבילת עיצוב.</p>
          ) : guide.id === 'checklist' && !hasBody && checklistRooms.length ? (
            // The checklist belongs to one room and its package: with several rooms the family picks which one.
            checklistRooms.map((room) => (
              <button key={room.key} className="link" type="button" aria-label={`למדריך: ${guide.title}, החדר של ${room.names}`} onClick={() => navigate(`${packagePath(room)}&view=checklist`)}>
                {checklistRooms.length > 1 ? `לחדר של ${room.names} ←` : 'למדריך ←'}
              </button>
            ))
          ) : ready ? (
            <button className="link" type="button" aria-label={`למדריך: ${guide.title}`} onClick={() => navigate(guide.id === 'center-wall' ? '/guides/main-wall' : `/guides/${guide.id}`)}>
              למדריך ←
            </button>
          ) : (
            <p className="soon" data-guide-soon={guide.id}>המדריך ייפתח כאן בקרוב.</p>
          )}
        </div>
      </article>
    )
  })
}
