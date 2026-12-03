import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Footer } from '../components/Footer'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { EditableImage } from '../components/EditableImage'
import { BRAND, BrandDivider } from '../components/brand'

/** About the studio — in the home page's look: full-width photo, small English label, star divider. */
export function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F8F6F2]" style={{ color: BRAND.body }}>
      <Header />

      <main>
        <EditableImage
          k="about.img"
          src="/assets/about-hero.jpg"
          alt="חדר ילדים מעוצב בגוונים חמים"
          className="block aspect-[1/1.05] w-full object-cover sm:aspect-[21/9]"
        />

        <section className="mx-auto max-w-2xl px-5 pt-7 pb-12 text-center sm:pt-12 sm:pb-20" aria-labelledby="about-title">
          <EditableText k="about.label" as="p" className="text-[10.5px] tracking-[0.28em] text-[#7E7469] uppercase [direction:ltr]">
            {'ABOUT THE STUDIO'}
          </EditableText>
          <h1 id="about-title" className="mt-3 text-[2rem] leading-[1.25] font-normal sm:text-[2.6rem]" style={{ color: BRAND.ink }}>
            <EditableText k="about.title">{'עיצוב חדרי ילדים עם חשיבה גדולה\nעל הקטנים.'}</EditableText>
          </h1>
          <BrandDivider />
          <EditableText k="about.intro" as="p" className="mt-3 text-[15px] leading-7 sm:mt-4 sm:text-base sm:leading-8">
            {'סטודיו לעיצוב חדרי ילדים, שמביא את הידע, הניסיון והאהבה לעיצוב פנים – אל תוך פתרון פשוט, נגיש ומעורר השראה.'}
          </EditableText>
          <EditableText k="about.story" as="p" className="mt-3 text-[15px] leading-7 sm:mt-4 sm:text-base sm:leading-8">
            {'מאחורי הסטודיו ניסיון של למעלה מ-15 שנה בעיצוב חללים, עם רקע אקדמי בעיצוב באיטליה וצוות שחי את הפרטים הקטנים שהופכים חדר לסביבה נעימה, מעצבת ומלאת דמיון.'}
          </EditableText>
          <EditableText k="about.slogan" as="p" className="mt-6 text-[1.1rem] leading-8 font-bold sm:text-xl" >
            {'כל המחשבה מאחורי חדר מעוצב.\nכל הקסם, בלי כל המאמץ.'}
          </EditableText>

          <Link
            to="/questionnaire"
            className="mx-auto mt-8 flex w-full max-w-sm items-center justify-between rounded-full px-7 py-4 text-[15px] text-white shadow-sm transition-opacity hover:opacity-90"
            style={{ backgroundColor: BRAND.olive }}
          >
            <EditableText k="about.cta">{'בואו נמצא את העיצוב שלכם'}</EditableText>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  )
}
