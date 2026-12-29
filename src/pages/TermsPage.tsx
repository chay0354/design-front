import { Link } from 'react-router-dom'
import { BrushTitle } from '../components/BrushTitle'
import { Footer } from '../components/Footer'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { TERMS_SECTIONS } from '../data/legal'

const LETTERS = 'אבגדהוזחט'

export function TermsPage() {
  return (
    <div className="min-h-screen bg-[#FBFAF8]">
      <Header />

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <header className="mb-10 text-center">
          <BrushTitle as="h1" className="text-2xl sm:text-4xl">
            תקנון ותנאי שימוש באתר PETITE DREAMS
          </BrushTitle>
        </header>

        <div className="space-y-4">
          {TERMS_SECTIONS.map((section, index) => (
            <section key={section.title} className="rounded-md border border-[#EDE6DE] bg-white px-5 py-5 sm:px-7">
              <h2 className="mb-3 text-lg font-medium text-[#2F2B28]">
                {index + 1}. <EditableText k={`terms.${index}.title`}>{section.title}</EditableText>
              </h2>
              <ol className="space-y-2 text-sm leading-7 text-[#4A4540]">
                {section.clauses.map((clause, clauseIndex) => (
                  <li key={clause} className="flex gap-2">
                    <span className="shrink-0 text-[#A27A5C]">{LETTERS[clauseIndex]}.</span>
                    <EditableText k={`terms.${index}.${clauseIndex}`}>{clause}</EditableText>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          <section className="rounded-md border border-[#EDE6DE] bg-white px-5 py-5 sm:px-7">
            <h2 className="mb-3 text-lg font-medium text-[#2F2B28]">{TERMS_SECTIONS.length + 1}. יצירת קשר</h2>
            <EditableText k="terms.contact" as="p" className="text-sm leading-7 text-[#4A4540]">
              {'בכל עניין הנוגע לתקנון, לתפעול האתר, לרכישה או לגישה לחבילה שנרכשה, ניתן לפנות אלינו באמצעות פרטי יצירת הקשר המופיעים באתר.'}
            </EditableText>
            <p className="mt-3 text-sm leading-7 text-[#4A4540]">
              <span className="font-medium">PETITE DREAMS</span>
              <br />
              דוא"ל:{' '}
              <a href="mailto:studio@petite-dreams.com" className="text-[#A27A5C] hover:underline">
                studio@petite-dreams.com
              </a>
            </p>
          </section>

          <section className="rounded-md bg-[#F3EEE9] px-5 py-5 sm:px-7">
            <h2 className="mb-2 text-base font-medium text-[#2F2B28]">הערה חשובה</h2>
            <EditableText k="terms.note" as="p" className="text-sm leading-7 text-[#4A4540]">
              {'תקנון זה נועד להסדיר את תנאי השימוש באתר ואינו גורע מזכויות המוקנות לצרכן על פי דין.'}
            </EditableText>
          </section>
        </div>

        <EditableText k="terms.updated" as="p" className="mt-6 text-center text-xs text-[#8B8B8B]">{'עודכן לאחרונה: אוקטובר 2026'}</EditableText>

        <div className="mt-10 text-center">
          <Link
            to="/questionnaire"
            className="inline-block rounded-md bg-[#B39A86] px-8 py-2.5 text-sm text-white transition-colors hover:bg-[#9F8673]"
          >
            לכל החבילות
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  )
}
