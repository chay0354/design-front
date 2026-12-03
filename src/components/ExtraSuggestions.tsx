import { useNavigate } from 'react-router-dom'
import { Sparkles, ArrowLeft } from 'lucide-react'
import { extraSuggestions, useExtraPicks } from '../data/extraPackages'
import type { User } from '../utils/auth'
import { kidAgeToday, roomKids } from '../utils/rooms'

/** Personal area: packages that fit the family's children and that they have not bought yet. */
export function ExtraSuggestions({ user }: { user: User }) {
  const navigate = useNavigate()
  useExtraPicks()
  const active = user.children.filter((child) => !child.archivedAt)
  const kids = active.flatMap((child) => roomKids(child).map((kid) => ({ age: kidAgeToday(kid, child.purchaseDate), gender: kid.gender })))
  if (!kids.length) return null
  const suggestions = extraSuggestions(user.children, kids)
  if (!suggestions.length) return null
  return (
    <section className="rounded-[28px] border border-[#EFE5DA] bg-white px-4 py-6 sm:px-7" data-extra-suggestions>
      <h2 className="mb-1 flex items-center justify-center gap-2 text-center text-xl font-medium text-[#3B302A]">
        <Sparkles className="h-5 w-5 text-[#8B6A3E]" strokeWidth={1.4} /> עוד חבילות שיכולות לאהוב
      </h2>
      <p className="mb-4 text-center text-sm text-[#7A6F66]">לפי הגילאים של הילדים, ורק נושאים שעוד לא רכשתם.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {suggestions.map((s) => (
          <button
            key={`${s.gender}:${s.ageId}:${s.theme.id}`}
            type="button"
            onClick={() => navigate('/questionnaire')}
            className="flex flex-col items-start gap-1 rounded-2xl border border-[#EFE5DA] bg-[#FBF7F2] px-4 py-4 text-right hover:border-[#D4C4B0]"
          >
            {s.picked && <span className="rounded-full bg-[#F4E7DB] px-2 py-0.5 text-[11px] text-[#8A6A52]">מומלץ</span>}
            <span className="text-[16px] font-medium text-[#3B302A]">{s.theme.name}</span>
            <span className="text-xs text-[#8A7A6B]">גילאי {s.ageId}</span>
            {s.note && <span className="text-[13px] text-[#5F554C]">{s.note}</span>}
            <span className="mt-1 inline-flex items-center gap-1 text-[13px] text-[#9C7E66]">
              לגלות <ArrowLeft className="h-3 w-3" />
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
