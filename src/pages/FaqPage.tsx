import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { openHelpChat } from '../components/HelpChat'
import { StarDivider, ShortFooter } from '../components/pageFrame'
import { FAQ_SECTIONS } from '../data/faq'
import { useLiveFeatures, useLiveFeaturesSettled } from '../data/liveFeatures'
import { useSiteTexts } from '../data/siteTexts'

const LEGAL = { terms: { to: '/terms', label: 'לתקנון ותנאי השימוש' }, privacy: { to: '/privacy', label: 'למדיניות הפרטיות' } }

/** "לפני שרוכשים": the approved questions in four categories. The wording lives in data/faq.ts and in the site texts. */
export function FaqPage() {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const { text, editing } = useSiteTexts()
  const live = useLiveFeatures()
  const settled = useLiveFeaturesSettled()
  const shown = (when?: 'ella' | 'masterclass') => editing || !when || live[when]

  return (
    <div className="min-h-screen bg-[#F8F6F2] min-[561px]:bg-white">
      <Header />
      <main className="mx-auto max-w-[560px] bg-[#F8F6F2]" data-faq style={settled ? undefined : { visibility: 'hidden' }}>
        <header className="px-5 pt-[31px] pb-2 text-center">
          <h1 className="text-[28px] leading-[1.35] font-medium text-[#3C3834]">
            <EditableText k="faq2.title">{'לפני שרוכשים'}</EditableText>
          </h1>
          <StarDivider />
          <EditableText k="faq2.subtitle" as="p" className="text-[16px] leading-[1.75] text-[#4D4842]">
            {'כל מה שכדאי לדעת לפני שמתחילים.'}
          </EditableText>
        </header>

        {FAQ_SECTIONS.map((section) => {
          const items = section.items.filter((item) => shown(item.when))
          return (
            <section key={section.id} className="px-5 pt-[26px]" data-faq-section={section.id} aria-labelledby={`faq-${section.id}`}>
              <h2 id={`faq-${section.id}`} className="pb-3 text-center text-[20px] font-medium text-[#7A5F44]">
                <EditableText k={`faq2.${section.id}.title`}>{section.title}</EditableText>
              </h2>
              <div className="border-t border-[#DAD4CB]">
                {items.map((item) => {
                  const key = `faq2.${section.id}.${item.id}`
                  const open = editing || openKey === key
                  return (
                    <div key={key} className="border-b border-[#DAD4CB]">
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
                            className="flex min-h-[56px] w-full items-center justify-between gap-4 py-3 text-right text-[16px] leading-[1.5] font-normal text-[#3C3834]"
                          >
                            {text(`${key}.q`, item.q)}
                            <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-[#7A5F44]" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                              <path d={open ? 'M4 13l6-6 6 6' : 'M4 7l6 6 6-6'} />
                            </svg>
                          </button>
                        )}
                      </h3>
                      {open && (
                        <div id={`${key}-a`} role="region" aria-labelledby={editing ? undefined : `${key}-q`} className="space-y-2 pb-5 text-[15px] leading-[1.75] text-[#4D4842]">
                          {item.a.map((part, i) => shown(part.when) && (
                            <EditableText key={i} k={`${key}.a${i}`} as="p">{live.serviceFaq?.[`${key}.a${i}`] || part.text}</EditableText>
                          ))}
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

        <section className="px-5 py-8 text-center">
          <EditableText k="faq2.help" as="p" className="text-[15px] leading-[1.75] text-[#4D4842]">{'לא מצאתם את מה שחיפשתם?'}</EditableText>
          <button type="button" onClick={openHelpChat} className="min-h-11 text-[15px] text-[#7A5F44] underline">
            לשאול את <bdi>Petite Assistant</bdi>
          </button>
        </section>

        <section className="bg-[#E9E4DE] px-5 pt-6 pb-7">
          <Link to="/questionnaire" className="flex min-h-12 w-full items-center justify-center gap-3 bg-[#7A5F44] px-3 py-2.5 text-[16px] text-white transition-opacity hover:opacity-90">
            <EditableText k="faq2.cta">{'העיצוב מתחיל כאן'}</EditableText>
            <span aria-hidden="true">←</span>
          </Link>
        </section>
      </main>
      <ShortFooter links={[{ to: '/terms', label: 'תקנון ותנאי שימוש' }, { to: '/privacy', label: 'מדיניות פרטיות' }]} />
    </div>
  )
}
