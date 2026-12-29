import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { EditableImage } from '../components/EditableImage'
import { BRAND } from '../components/brand'
import { ShortFooter, StarDivider } from '../components/pageFrame'

/** About the studio, About V6 (approved 22.12): the soft studio collage shown whole (16:9, never cropped), regular hyphens. */
export function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F8F6F2] min-[561px]:bg-white" style={{ color: BRAND.body }}>
      <Header />

      <main className="mx-auto max-w-[560px] bg-[#F8F6F2]">
        {/* Its own key per approved version: an image the studio saved for an older design ("about.img")
            must not cover the newly approved one. The old image stays saved. */}
        <EditableImage
          k="about.img.v6"
          src="/assets/about-hero-v6.webp"
          alt="קולאז׳ השראה ותהליך עבודה בסטודיו Petite Dreams"
          className="mx-auto block aspect-[16/9] h-auto w-full max-w-[560px] object-contain"
        />

        <section className="mx-auto max-w-[560px] px-5 pt-[25px] pb-7 text-center" aria-labelledby="about-title">
          <EditableText k="about.label" as="p" className="text-[12px] font-medium tracking-[3px] text-[#7A5F44] uppercase [direction:ltr]">
            {'ABOUT THE STUDIO'}
          </EditableText>
          <h1 id="about-title" className="mx-auto mt-0.5 max-w-[350px] text-[28px] leading-[1.35] font-medium [text-wrap:balance]" style={{ color: BRAND.ink }}>
            <EditableText k="about.title">{'עיצוב חדרי ילדים עם חשיבה גדולה על הקטנים.'}</EditableText>
          </h1>
          <StarDivider />
          <EditableText k="about.intro" as="p" className="mb-[15px] text-[16px] leading-[1.75] text-[#4D4842]">
            {'סטודיו לעיצוב חדרי ילדים, שמביא את הידע, הניסיון והאהבה לעיצוב פנים - אל תוך פתרון פשוט, נגיש ומעורר השראה.'}
          </EditableText>
          <EditableText k="about.story" as="p" className="mb-[15px] text-[16px] leading-[1.75] text-[#4D4842]">
            {'מאחורי הסטודיו למעלה מ-15 שנות ניסיון בעיצוב פנים, עם פרויקטים בארץ ובעולם, תואר שני בעיצוב מאיטליה וצוות שחי את הפרטים הקטנים שהופכים חדר לסביבה נעימה, מעוצבת ומלאת דמיון.'}
          </EditableText>
        </section>

        <section className="mx-auto max-w-[560px] bg-[#E9E4DE] px-5 pt-6 pb-7 text-center">
          <div>
            <EditableText k="about.slogan" as="h2" className="mb-5 text-[21px] leading-[1.5] font-medium text-[#3C3834]">
              {'כל המחשבה מאחורי חדר מעוצב.\nכל הקסם, בלי כל המאמץ.'}
            </EditableText>
            <Link
              to="/questionnaire"
              className="flex min-h-12 w-full items-center justify-center gap-3 px-3 py-2.5 text-[16px] text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#7A5F44' }}
            >
              <EditableText k="about.cta">{'בואו נמצא את העיצוב שלכם'}</EditableText>
              <span aria-hidden="true">←</span>
            </Link>
          </div>
        </section>
      </main>

      <ShortFooter links={[{ to: '/faq', label: 'שאלות ותשובות' }, { to: '/gift', label: 'שובר מתנה' }]} />
    </div>
  )
}
