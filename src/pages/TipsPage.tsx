import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { PageLoading } from '../components/PageLoading'
import { ShortFooter, StarDivider } from '../components/pageFrame'
import { ToolkitGuides } from '../components/ToolkitGuides'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { DEFAULT_APPLICATION_GUIDES, useApplicationGuides, useGuidesPayload } from '../utils/guideVideos'
import { getAccountRooms } from '../utils/rooms'
import '../styles/v11/s11.css'

/** Texts are edited in the admin (site texts "guides.*"). */
const TIPS = [
  { title: 'פריט אזל? חפשו לפי תמונה', text: 'שמרו את תמונת הפריט מהחבילה והעלו אותה לחיפוש לפי תמונה באתר החנות. כדאי להשוות גם מידות, חומר וגוון.' },
  { title: 'שומרים על הפלטה', text: 'גם כשהפריט אינו זהה לגמרי, בחרו גוון מתוך פלטת הצבעים של החבילה. כך העיצוב נשאר שלם.' },
  { title: 'צבעים במסך ובמציאות', text: 'גוונים נראים אחרת בכל מסך. חפשו ביקורות עם תמונות של לקוחות, ולפני צביעה בדקו דוגמת צבע בחדר.' },
  { title: 'מזמינים בזמן', text: 'משלוחים מחו״ל לוקחים זמן. כדאי להזמין לפחות חודש לפני המועד שבו תרצו לסיים את החדר.' },
  { title: 'שואלים לפני שקונים', text: 'אם חסרה מידה, חומר או סוג חיבור חשמלי בעמוד המוצר, שאלו את המוכר לפני ההזמנה.' },
  { title: 'בודקים כשהחבילה מגיעה', text: 'פתחו ובדקו את הפריטים מיד עם קבלתם, וצלמו כל פגם. ברוב החנויות יש זמן מוגבל לפנות אליהן. אשרו קבלה רק אחרי שבדקתם.' },
]

/** "לכל מדריכי היישום": one page with every implementation guide, and the shopping tips under them. */
export function TipsPage() {
  const { user, loading } = useAuth()
  const { packages, getPackageById, loading: dataLoading } = useData()
  const edited = useApplicationGuides()
  const payload = useGuidesPayload()
  if (loading || edited === undefined || payload === undefined || (user && dataLoading)) return <PageLoading />
  const rooms = user ? getAccountRooms(user, packages, getPackageById) : []
  return (
    <div className="min-h-screen bg-[#F8F6F2] min-[561px]:bg-white">
      <Header />
      <div className="v11-s11">
        <main className="bg-[#F8F6F2]" data-guides-index>
          <header className="px-5 pt-[31px] pb-2 text-center">
            <h1 className="text-[28px] leading-[1.35] font-medium text-[#3C3834]"><EditableText k="guides.title">{'כל מדריכי היישום'}</EditableText></h1>
            <StarDivider />
            <EditableText k="guides.subtitle" as="p" className="text-[16px] leading-[1.75] text-[#4D4842]">{'הידע והכלים ליישום חבילות העיצוב שלכם, במקום אחד.'}</EditableText>
          </header>
          <section className="toolkit">
            <ToolkitGuides guides={edited ?? DEFAULT_APPLICATION_GUIDES} rooms={rooms} corners={Boolean(payload?.structured?.corners)} entitled={payload?.entitled === true} />
            {payload?.entitled !== true && (
              <Link to={user ? '/questionnaire' : '/login'} className="link inline-block pt-3">{user ? 'לבחירת חבילת עיצוב ←' : 'לכניסה לאזור האישי ←'}</Link>
            )}
          </section>
          <section className="px-5 pt-2 pb-8 text-center">
            <h2 className="pb-3 text-[21px] font-medium text-[#3C3834]"><EditableText k="guides.tips">{'טיפים לקנייה חכמה'}</EditableText></h2>
            <div className="border-t border-[#DAD4CB]">
              {TIPS.map((tip, i) => (
                <article key={tip.title} className="border-b border-[#DAD4CB] py-4">
                  <EditableText k={`guides.tip${i}.title`} as="h3" className="text-[16px] font-medium text-[#7A5F44]">{tip.title}</EditableText>
                  <EditableText k={`guides.tip${i}.text`} as="p" className="mt-1 text-[15px] leading-[1.7] text-[#4D4842]">{tip.text}</EditableText>
                </article>
              ))}
            </div>
            <p className="pt-5 text-[15px] text-[#4D4842]">
              צריכים עזרה? <a className="text-[#7A5F44] underline" href="mailto:studio@petite-dreams.com">studio@petite-dreams.com</a>
            </p>
          </section>
        </main>
      </div>
      <ShortFooter links={[{ to: '/account', label: 'האזור האישי' }, { to: '/faq', label: 'שאלות ותשובות' }]} />
    </div>
  )
}
