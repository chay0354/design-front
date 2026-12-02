import { Package, Search, Sparkles } from 'lucide-react'
import { Footer } from '../components/Footer'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'

export function TipsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FDFCFB]">
      <Header />

      <div className="mx-auto max-w-5xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <EditableText k="tips.1" as="h1" className="mb-3 text-4xl font-light text-[#4A4A4A]">{"טיפים ועצות שימושיות"}</EditableText>
          <EditableText k="tips.2" as="p" className="text-lg text-[#6B6B6B]">{"כל מה שצריך לדעת על מציאת מוצרים, השוואת מחירים והזמנה חכמה"}</EditableText>
        </div>

        <div className="space-y-8">
          <div className="rounded-sm border border-[#E8DED2] bg-white p-8 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-sm bg-[#D4E7F7]">
                <Search className="h-6 w-6 text-[#6A9AC4]" />
              </div>
              <EditableText k="tips.3" as="h2" className="text-2xl font-normal text-[#4A4A4A]">{"מציאת מוצר דומה במידה והמוצר אזל מהמלאי"}</EditableText>
            </div>

            <div className="space-y-4 text-[#6B6B6B]">
              <div className="rounded-sm border-r-4 border-[#6A9AC4] bg-[#F0F8FF] p-4">
                <h3 className="mb-2 flex items-center gap-2 font-normal text-[#4A4A4A]">
                  <Sparkles className="h-5 w-5 text-[#6A9AC4]" />
                  שימוש בתמונת המוצר לחיפוש
                </h3>
                <EditableText k="tips.4" as="p" className="text-sm">{"ב-AliExpress: לחצי על אייקון המצלמה בסרגל החיפוש והעלי את תמונת המוצר מהחבילה שלך. המערכת תמצא מוצרים דומים אוטומטית."}</EditableText>
              </div>

              <div className="rounded-sm border-r-4 border-[#6A9AC4] bg-[#F0F8FF] p-4">
                <h3 className="mb-2 flex items-center gap-2 font-normal text-[#4A4A4A]">
                  <Package className="h-5 w-5 text-[#6A9AC4]" />
                  התאמת צבעים
                </h3>
                <EditableText k="tips.5" as="p" className="text-sm">{"השתמשי בלוח הצבעים שמגיע עם החבילה שלך! גם אם המוצר לא זהה לחלוטין, וודאי שהצבעים מתאימים לפלטה המקורית לשמירה על הרמוניה בעיצוב."}</EditableText>
              </div>
            </div>
          </div>

          <div className="rounded-sm border border-[#E8DED2] bg-white p-8 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-sm bg-[#E8D4E8]">
                <Sparkles className="h-6 w-6 text-[#A488A4]" />
              </div>
              <EditableText k="tips.6" as="h2" className="text-2xl font-normal text-[#4A4A4A]">{"טיפים כלליים לקנייה חכמה"}</EditableText>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-sm border border-[#E8DED2] bg-[#F9F7F4] p-4">
                <EditableText k="tips.7" as="h3" className="mb-2 font-normal text-[#4A4A4A]">{"🎨 התאמת גוונים"}</EditableText>
                <EditableText k="tips.8" as="p" className="text-sm text-[#6B6B6B]">{"צבעים במסך עשויים להיראות שונה מהמציאות. קראי ביקורות עם תמונות ממשתמשים אחרים לראות את הצבע האמיתי."}</EditableText>
              </div>

              <div className="rounded-sm border border-[#E8DED2] bg-[#F9F7F4] p-4">
                <EditableText k="tips.9" as="h3" className="mb-2 font-normal text-[#4A4A4A]">{"⏰ תכנני מראש"}</EditableText>
                <EditableText k="tips.10" as="p" className="text-sm text-[#6B6B6B]">{"משלוחים בינלאומיים לוקחים זמן. הזמיני לפחות חודש לפני המועד הרצוי כדי להיות בטוחה שהכל יגיע בזמן."}</EditableText>
              </div>

              <div className="rounded-sm border border-[#E8DED2] bg-[#F9F7F4] p-4">
                <EditableText k="tips.11" as="h3" className="mb-2 font-normal text-[#4A4A4A]">{"💬 תקשרי עם המוכר"}</EditableText>
                <EditableText k="tips.12" as="p" className="text-sm text-[#6B6B6B]">{"אל תפחדי לשאול שאלות לפני הרכישה. מוכרים טובים ישמחו לענות על שאלות לגבי מידות, צבעים וזמני משלוח."}</EditableText>
              </div>

              <div className="rounded-sm border border-[#E8DED2] bg-[#F9F7F4] p-4">
                <EditableText k="tips.13" as="h3" className="mb-2 font-normal text-[#4A4A4A]">{"📦 בדקי מיד בקבלה"}</EditableText>
                <EditableText k="tips.14" as="p" className="text-sm text-[#6B6B6B]">{"פתחי חבילות מיד כשהן מגיעות ובדקי נזקים. יש זמן מוגבל לפתוח תביעה אם משהו לא בסדר."}</EditableText>
              </div>

              <div className="rounded-sm border border-[#E8DED2] bg-[#F9F7F4] p-4 md:col-span-2">
                <EditableText k="tips.15" as="h3" className="mb-2 font-normal text-[#4A4A4A]">{"🛡️ הגנת קונה"}</EditableText>
                <EditableText k="tips.16" as="p" className="text-sm text-[#6B6B6B]">{"באתרים כמו AliExpress יש הגנת קונה. אל תאשרי קבלת המוצר לפני שבאמת קיבלת אותו ובדקת שהוא תקין."}</EditableText>
              </div>
            </div>
          </div>

          <div className="rounded-sm bg-gradient-to-br from-[#F5F1ED] to-[#E8DED2] p-8 text-center">
            <EditableText k="tips.17" as="h3" className="mb-3 text-2xl font-light text-[#4A4A4A]">{"צריכה עזרה נוספת?"}</EditableText>
            <EditableText k="tips.18" as="p" className="mb-4 text-[#6B6B6B]">{"אם יש לך שאלות נוספות על תהליך הקנייה או איך למצוא מוצרים, אנחנו כאן לעזור!"}</EditableText>
            <p className="text-sm text-[#8B8B8B]">
              שלחי לנו הודעה באימייל:{' '}
              <a
                href="mailto:support@petitedreams.com"
                className="font-normal text-[#C8B6A6] hover:underline"
              >
                support@petitedreams.com
              </a>
            </p>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  )
}
