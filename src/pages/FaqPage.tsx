import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { openHelpChat } from '../components/HelpChat'
import { StarDivider, ShortFooter } from '../components/pageFrame'
import { FAQ_SECTIONS, type FaqWhen } from '../data/faq'
import { useLiveFeatures, useLiveFeaturesSettled } from '../data/liveFeatures'
import { useSiteTexts } from '../data/siteTexts'

const LEGAL = { terms: { to: '/terms', label: 'לתקנון ותנאי השימוש' }, privacy: { to: '/privacy', label: 'למדיניות הפרטיות' } }

/** "לפני שרוכשים": the approved questions in four categories. The wording lives in data/faq.ts and in the site texts. */
export function FaqPage() {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const { text, editing } = useSiteTexts()
  const live = useLiveFeatures(true)
  const settled = useLiveFeaturesSettled()
  const shown = (when?: FaqWhen) => editing || !when || (when === 'masterclassSoon' ? !live.masterclass : live[when])

  return (
    <div className="min-h-screen bg-[#F7F5F1]">
      <Header />
      <main dir="rtl" className="mx-auto max-w-[560px] text-right [overflow-wrap:anywhere]" data-faq style={settled ? undefined : { visibility: 'hidden' }}>
        <header className="px-6 pt-6 text-center">
          <p className="mb-2.5 font-serif text-xs tracking-[0.24em] text-[#745D46]" dir="ltr">FAQ</p>
          <h1 className="text-[28px] leading-[1.35] font-medium text-[#3C3834]">
            <EditableText k="faq2.title">{'לפני שרוכשים'}</EditableText>
          </h1>
          <EditableText k="faq2.subtitle" as="p" className="mt-2 text-[16px] leading-[1.75] text-[#4D4842]">
            {'כל מה שצריך לדעת לפני שמתחילים.'}
          </EditableText>
          <div className="flow-root [&>div]:my-2"><StarDivider /></div>
        </header>

        {FAQ_SECTIONS.map((section) => {
          const items = section.items.filter((item) => shown(item.when))
          return (
            <section key={section.id} className="px-6 pt-8 first-of-type:pt-3" data-faq-section={section.id} aria-labelledby={`faq-${section.id}`}>
              <h2 id={`faq-${section.id}`} className="bg-[#EAE2D6] px-3 py-3 text-center text-[18px] leading-[1.25] font-bold text-[#745D46] sm:text-[20px]">
                <EditableText k={`faq2.${section.id}.title`}>{section.title}</EditableText>
              </h2>
              <div>
                {items.map((item) => {
                  const key = `faq2.${section.id}.${item.id}`
                  const open = editing || openKey === key
                  return (
                    <div key={key} className="border-b border-[#DED6CC]">
                      <h3>
                        {editing ? (
                          <EditableText k={`${key}.q`} as="div" className="py-4 text-[16px] leading-[1.5] text-[#3C3834]">{item.q}</EditableText>
                        ) : (
                          <button
                            type="button"
                            id={`${key}-q`}
                            aria-expanded={open}
                            aria-controls={`${key}-a`}
                            onClick={() => setOpenKey(open ? null : key)}
                            className="flex min-h-12 w-full items-center justify-between gap-4 py-2.5 text-right text-[16px] leading-[1.5] font-normal text-[#3C3834] aria-expanded:font-medium"
                          >
                            <span className="min-w-0">{text(`${key}.q`, item.q)}</span>
                            <span aria-hidden="true" className="w-5 shrink-0 text-center text-xl font-normal text-[#745D46]">{open ? '−' : '+'}</span>
                          </button>
                        )}
                      </h3>
                      {open && (
                        <div id={`${key}-a`} role="region" aria-labelledby={editing ? undefined : `${key}-q`} className="space-y-2 pb-5 text-[15px] leading-[1.75] text-[#4D4842]">
                          {item.a.map((part, i) => shown(part.when) && (
                            <EditableText key={i} k={`${key}.a${i}`} as="p">{live.serviceFaq?.[`${key}.a${i}`] || part.text}</EditableText>
                          ))}
                          {item.id === 'furniture' && live.masterclass && (
                            <Link to="/account" className="inline-block py-2 text-[#745D46] underline">ל־Furniture Masterclass באזור האישי</Link>
                          )}
                          {(item.links || item.id === 'support') && (
                            <p className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[14px] text-[#7A5F44] underline">
                              {item.links?.map((name) => <Link key={name} to={LEGAL[name].to}>{LEGAL[name].label}</Link>)}
                              {item.id === 'support' && <a href="mailto:studio@petite-dreams.com">שליחת מייל לסטודיו</a>}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}

        <section className="px-6 pt-10 pb-7 text-center">
          <h2 className="text-[23px] font-medium text-[#3C3834]">
            <EditableText k="faq2.ready">{'מוכנים ליצור את החדר שלהם?'}</EditableText>
          </h2>
          <EditableText k="faq2.intro" as="p" className="mt-2 mb-5 text-[16px] text-[#4D4842]">{'העיצוב מתחיל בשאלון קצר, ללא התחייבות.'}</EditableText>
          <Link to="/questionnaire" className="mb-6 flex min-h-12 w-full items-center justify-center gap-3 bg-[#7A5F44] px-3 py-2.5 text-[16px] text-white transition-opacity hover:opacity-90">
            <EditableText k="faq2.cta">{'העיצוב מתחיל כאן'}</EditableText>
            <span aria-hidden="true">←</span>
          </Link>
          <EditableText k="faq2.help" as="p" className="text-[15px] leading-[1.75] text-[#4D4842]">{'לא מצאתם את מה שחיפשתם?'}</EditableText>
          <button type="button" onClick={openHelpChat} className="min-h-11 text-[15px] text-[#7A5F44] underline">
            לשאול את <bdi>Petite Assistant</bdi>
          </button>
        </section>

      </main>
      <ShortFooter links={[{ to: '/terms', label: 'תקנון ותנאי שימוש' }, { to: '/privacy', label: 'מדיניות פרטיות' }]} />
    </div>
  )
}
