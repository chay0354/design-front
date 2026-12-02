import { Link } from 'react-router-dom'
import { Heart, Mail } from 'lucide-react'
import { EditableText } from './EditableText'
import { useAuth } from '../contexts/AuthContext'

export function Footer() {
  const { user } = useAuth()
  return (
    <footer className="mt-auto border-t border-[#E8DED2] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8 grid gap-8 md:grid-cols-4">
          <div>
            <div className="mb-4 text-2xl font-light tracking-wide text-[#4A4A4A]">
              PETITE DREAMS
            </div>
            <EditableText k="footer.1" as="p" className="text-sm text-[#6B6B6B]">{"הופכים עיצובי חדרים יפים לנגישים לכל משפחה"}</EditableText>
          </div>

          <div>
            <EditableText k="footer.2" as="h3" className="mb-4 font-normal text-[#4A4A4A]">{"קישורים מהירים"}</EditableText>
            <ul className="space-y-2">
              {[
                ['/', 'בית'],
                ['/about', 'אודות'],
                ['/questionnaire', 'התחל'],
                user ? ['/account', 'האזור האישי'] : ['/login', 'התחברות לאזור האישי'],
                ['/faq', 'לפני שרוכשים'],
              ].map(([to, label]) => (
                <li key={to}>
                  <Link to={to} className="text-sm text-[#6B6B6B] hover:text-[#C8B6A6]">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <EditableText k="footer.3" as="h3" className="mb-4 font-normal text-[#4A4A4A]">{"משפטי"}</EditableText>
            <ul className="space-y-2">
              <li>
                <Link to="/terms" className="text-sm text-[#6B6B6B] hover:text-[#C8B6A6]">
                  תנאי שימוש
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="text-sm text-[#6B6B6B] hover:text-[#C8B6A6]">
                  מדיניות פרטיות
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <EditableText k="footer.4" as="h3" className="mb-4 font-normal text-[#4A4A4A]">{"יצירת קשר"}</EditableText>
            <a
              href="mailto:studio@petite-dreams.com"
              className="flex items-center gap-2 text-sm text-[#6B6B6B] hover:text-[#C8B6A6]"
            >
              <Mail className="h-4 w-4" />
              studio@petite-dreams.com
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 border-t border-[#E8DED2] pt-8 md:flex-row">
          <EditableText k="footer.5" as="p" className="text-sm text-[#6B6B6B]">{"© 2026 PETITE DREAMS. כל הזכויות שמורות."}</EditableText>
          <p className="flex items-center gap-1 text-sm text-[#6B6B6B]">
            נוצר עם <Heart className="h-4 w-4 fill-current text-[#C8B6A6]" /> למשפחות
          </p>
        </div>
      </div>
    </footer>
  )
}
