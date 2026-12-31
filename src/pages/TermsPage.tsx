import { Link } from 'react-router-dom'
import { EditableText } from '../components/EditableText'
import { LegalDocument, type LegalSection } from '../components/LegalDocument'
import { TERMS_SECTIONS } from '../data/legal'

const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'
const sections: LegalSection[] = [
  ...TERMS_SECTIONS.map(({ title, clauses }, index) => ({
    titleKey: `terms.${index}.title`,
    title,
    body: (
      <ol className="space-y-3">
        {clauses.map((clause, i) => (
          <li key={i} className="flex gap-2">
            <span className="shrink-0 text-[#745D46]">{LETTERS[i] ?? i + 1}.</span>
            <EditableText k={`terms.${index}.${i}`} className="min-w-0">{clause}</EditableText>
          </li>
        ))}
      </ol>
    ),
  })),
  {
    title: 'יצירת קשר',
    body: (
      <>
        <EditableText k="terms.contact" as="p">
          {'בכל עניין הנוגע לתקנון, לתפעול האתר, לרכישה או לגישה לחבילה שנרכשה, ניתן לפנות אלינו באמצעות פרטי יצירת הקשר המופיעים באתר.'}
        </EditableText>
        <p className="mt-3">
          <span className="font-medium">PETITE DREAMS</span>
          <br />
          דוא"ל:{' '}
          <a dir="ltr" href="mailto:studio@petite-dreams.com" className="text-[#745D46] underline underline-offset-4">
            studio@petite-dreams.com
          </a>
        </p>
      </>
    ),
  },
  {
    title: 'הערה חשובה',
    body: (
      <EditableText k="terms.note" as="p">
        {'תקנון זה נועד להסדיר את תנאי השימוש באתר ואינו גורע מזכויות המוקנות לצרכן על פי דין.'}
      </EditableText>
    ),
  },
]

export function TermsPage() {
  return (
    <LegalDocument kind="terms" title="תקנון ותנאי שימוש" sections={sections}>
      <EditableText k="terms.updated" as="p" className="mt-8 text-sm text-[#745D46]">{'עודכן לאחרונה: אוקטובר 2026'}</EditableText>
      <div className="mt-8 text-center">
        <Link to="/questionnaire" className="inline-block px-8 py-3 text-[#745D46] underline underline-offset-4">
          לכל החבילות
        </Link>
      </div>
    </LegalDocument>
  )
}
