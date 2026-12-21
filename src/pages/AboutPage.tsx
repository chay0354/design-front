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
          src="/assets/about-hero-v5.webp"
          alt="קולאז׳ השראה ותהליך עבודה בסטודיו Petite Dreams"
          className="block aspect-[4/3] w-full object-cover [object-position:center_58%] sm:aspect-[21/9]"
        />

        <section className="mx-auto max-w-2xl px-5 pt-6 pb-7 text-center sm:pt-12 sm:pb-12" aria-labelledby="about-title">
          <EditableText k="about.label" as="p" className="text-[13px] tracking-[0.28em] text-[#7A5F44] uppercase [direction:ltr]">
            {'ABOUT THE STUDIO'}
          </EditableText>
          <h1 id="about-title" className="mt-3 text-[2rem] leading-[1.25] font-normal sm:text-[2.6rem]" style={{ color: BRAND.ink }}>
            <EditableText k="about.title">{'עיצוב חדרי ילדים עם\nחשיבה גדולה על הקטנים.'}</EditableText>
          </h1>
          <BrandDivider />
          <EditableText k="about.intro" as="p" className="mt-3 text-[15px] leading-7 sm:mt-4 sm:text-base sm:leading-8">
            {'סטודיו לעיצוב חדרי ילדים, שמביא את הידע, הניסיון והאהבה לעיצוב פנים – אל תוך פתרון פשוט, נגיש ומעורר השראה.'}
          </EditableText>
          <EditableText k="about.story" as="p" className="mt-3 text-[15px] leading-7 sm:mt-4 sm:text-base sm:leading-8">
            {'מאחורי הסטודיו למעלה מ־15 שנות ניסיון בעיצוב פנים, עם פרויקטים בארץ ובעולם, תואר שני בעיצוב מאיטליה וצוות שחי את הפרטים הקטנים שהופכים חדר לסביבה נעימה, מעוצבת ומלאת דמיון.'}
          </EditableText>
        </section>

        <section className="bg-[#E9E4DE] px-5 pt-6 pb-7 text-center sm:py-12">
          <div className="mx-auto max-w-md">
            <EditableText k="about.slogan" as="h2" className="text-[21px] leading-[1.5] font-medium text-[#3C3834] sm:text-2xl">
              {'כל המחשבה מאחורי חדר מעוצב.\nכל הקסם, בלי כל המאמץ.'}
            </EditableText>
            <Link
              to="/questionnaire"
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-3 px-3 py-2.5 text-[16px] text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#7A5F44' }}
            >
              <EditableText k="about.cta">{'בואו נמצא את העיצוב שלכם'}</EditableText>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
