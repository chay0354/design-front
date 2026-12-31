import { EditableText } from '../components/EditableText'
import { LegalDocument, type LegalSection } from '../components/LegalDocument'

const sections: LegalSection[] = [
  {
    titleKey: 'privacy.2', title: '1. מבוא',
    body: (
      <>
        <EditableText k="privacy.3" as="p">{"PETITE DREAMS (\"אנחנו\", \"שלנו\") מחויבת להגן על הפרטיות שלך. מדיניות פרטיות זו מסבירה כיצד אנו אוספים, משתמשים ומגינים על המידע האישי שלך."}</EditableText>
      </>
    ),
  },
  {
    titleKey: 'privacy.4', title: '2. מידע שאנו אוספים',
    body: (
      <>
        <EditableText k="privacy.5" as="p" className="mb-2">{"אנו עשויים לאסוף את סוגי המידע הבאים:"}</EditableText>
        <ul className="mr-6 space-y-2">
          <li>
            <strong className="text-[#4A4A4A]">מידע אישי:</strong> שם, כתובת אימייל, פרטי
            תשלום
          </li>
          <li>
            <strong className="text-[#4A4A4A]">מידע על הילד:</strong> שם הילד, גיל, מגדר,
            העדפות נושא (לצורך התאמת חבילות העיצוב)
          </li>
          <li>
            <strong className="text-[#4A4A4A]">מידע טכני:</strong> כתובת IP, סוג דפדפן, מערכת
            הפעלה
          </li>
          <li>
            <strong className="text-[#4A4A4A]">מידע שימוש:</strong> דפים שביקרת, חבילות שנצפו,
            פעולות באתר
          </li>
        </ul>
      </>
    ),
  },
  {
    titleKey: 'privacy.6', title: '3. כיצד אנו משתמשים במידע שלך',
    body: (
      <>
        <EditableText k="privacy.7" as="p" className="mb-2">{"אנו משתמשים במידע שנאסף עבור:"}</EditableText>
        <ul className="mr-6 space-y-1">
          <EditableText k="privacy.8" as="li">{"• עיבוד הזמנות ומתן גישה לחבילות העיצוב שלך"}</EditableText>
          <EditableText k="privacy.9" as="li">{"• התאמה אישית של המלצות עיצוב לפי גיל ומגדר הילד"}</EditableText>
          <EditableText k="privacy.10" as="li">{"• שליחת תזכורות לשדרוג כשהילד גדל"}</EditableText>
          <EditableText k="privacy.11" as="li">{"• שיפור השירותים והתוכן שלנו"}</EditableText>
          <EditableText k="privacy.12" as="li">{"• תקשורת בנוגע להזמנה שלך או שאלות תמיכה"}</EditableText>
          <EditableText k="privacy.13" as="li">{"• שליחת עדכונים שיווקיים (רק עם הסכמתך)"}</EditableText>
        </ul>
      </>
    ),
  },
  {
    titleKey: 'privacy.14', title: '4. אבטחת מידע',
    body: (
      <>
        <EditableText k="privacy.15" as="p">{"אנו מיישמים אמצעי אבטחה סטנדרטיים בתעשייה כדי להגן על המידע האישי שלך:"}</EditableText>
        <ul className="mr-6 mt-2 space-y-1">
          <EditableText k="privacy.16" as="li">{"• הצפנת SSL לכל העברות נתונים"}</EditableText>
          <EditableText k="privacy.17" as="li">{"• אחסון מאובטח של פרטי תשלום (לא שומרים מספרי כרטיס אשראי מלאים)"}</EditableText>
          <EditableText k="privacy.18" as="li">{"• גישה מוגבלת למידע אישי רק לעובדים מורשים"}</EditableText>
          <EditableText k="privacy.19" as="li">{"• ביקורות אבטחה ועדכונים שוטפים"}</EditableText>
        </ul>
      </>
    ),
  },
  {
    titleKey: 'privacy.20', title: '5. שיתוף מידע עם צדדים שלישיים',
    body: (
      <>
        <EditableText k="privacy.21" as="p" className="mb-2">{"אנו לא מוכרים את המידע האישי שלך. אנו עשויים לשתף מידע עם:"}</EditableText>
        <ul className="mr-6 space-y-1">
          <EditableText k="privacy.22" as="li">{"• מעבדי תשלומים (לעיבוד עסקאות מאובטחות)"}</EditableText>
          <EditableText k="privacy.23" as="li">{"• ספקי שירותים טכניים (אירוח, ניתוח נתונים)"}</EditableText>
          <EditableText k="privacy.24" as="li">{"• רשויות חוק (כנדרש על פי חוק)"}</EditableText>
        </ul>
        <p className="mt-2">
          <strong>חשוב:</strong> כאשר אתה לוחץ על קישורי קנייה ל-AliExpress או ספקים אחרים,
          אתה עוזב את האתר שלנו ומסכים למדיניות הפרטיות שלהם.
        </p>
      </>
    ),
  },
  {
    titleKey: 'privacy.25', title: '6. עוגיות (Cookies)',
    body: (
      <>
        <EditableText k="privacy.26" as="p">{"אנו משתמשים בעוגיות כדי לשפר את חוויית המשתמש שלך:"}</EditableText>
        <ul className="mr-6 mt-2 space-y-1">
          <EditableText k="privacy.27" as="li">{"• שמירה על העדפות התחברות"}</EditableText>
          <EditableText k="privacy.28" as="li">{"• ניתוח תנועה באתר"}</EditableText>
          <EditableText k="privacy.29" as="li">{"• התאמה אישית של תוכן"}</EditableText>
        </ul>
        <EditableText k="privacy.30" as="p" className="mt-2">{"ניתן לנטרל עוגיות בהגדרות הדפדפן שלך, אך זה עשוי להשפיע על הפונקציונליות של האתר."}</EditableText>
      </>
    ),
  },
  {
    titleKey: 'privacy.31', title: '7. הזכויות שלך',
    body: (
      <>
        <EditableText k="privacy.32" as="p" className="mb-2">{"יש לך את הזכויות הבאות לגבי המידע האישי שלך:"}</EditableText>
        <ul className="mr-6 space-y-1">
          <li>
            • <strong>גישה:</strong> לבקש עותק של המידע שלך
          </li>
          <li>
            • <strong>תיקון:</strong> לעדכן מידע לא מדויק
          </li>
          <li>
            • <strong>מחיקה:</strong> לבקש מחיקת החשבון והמידע שלך
          </li>
          <li>
            • <strong>ביטול הסכמה:</strong> להפסיק לקבל אימיילים שיווקיים בכל עת
          </li>
        </ul>
        <p className="mt-2">
          ליצירת קשר בנוגע לזכויות אלה, שלח אימייל אל:{' '}
          <a href="mailto:privacy@petite-dreams.com" dir="ltr" className="text-[#745D46] underline underline-offset-4">
            privacy@petite-dreams.com
          </a>
        </p>
      </>
    ),
  },
  {
    titleKey: 'privacy.33', title: '8. פרטיות ילדים',
    body: (
      <>
        <p>
          השירותים שלנו מיועדים להורים ומבוגרים. אנו אוספים רק מידע בסיסי על ילדים (שם, גיל,
          מגדר){' '}
          <strong className="text-[#4A4A4A]">רק דרך ההורה</strong> לצורך התאמת חבילות העיצוב.
          אנו לא אוספים ישירות מידע מילדים מתחת לגיל 18.
        </p>
      </>
    ),
  },
  {
    titleKey: 'privacy.34', title: '9. שינויים במדיניות הפרטיות',
    body: (
      <>
        <EditableText k="privacy.35" as="p">{"אנו עשויים לעדכן מדיניות פרטיות זו מעת לעת. נודיע לך על שינויים משמעותיים באמצעות אימייל או הודעה באתר. המשך השימוש באתר לאחר שינויים מהווה הסכמה למדיניות המעודכנת."}</EditableText>
      </>
    ),
  },
  {
    titleKey: 'privacy.36', title: '10. יצירת קשר',
    body: (
      <>
        <EditableText k="privacy.37" as="p">{"לשאלות או חששות לגבי מדיניות פרטיות זו:"}</EditableText>
        <div className="mt-2 space-y-1">
          <p>
            <strong>Email:</strong>{' '}
            <a href="mailto:privacy@petite-dreams.com" dir="ltr" className="text-[#745D46] underline underline-offset-4">
              privacy@petite-dreams.com
            </a>
          </p>
          <p>
            <strong>אתר:</strong> <a href="https://www.petite-dreams.com" dir="ltr" className="text-[#745D46] underline underline-offset-4">www.petite-dreams.com</a>
          </p>
        </div>
      </>
    ),
  },
]

export function PrivacyPage() {
  return (
    <LegalDocument kind="privacy" title={<EditableText k="privacy.1">{"מדיניות פרטיות"}</EditableText>} sections={sections}>
      <EditableText k="privacy.38" as="p" className="mt-8 text-sm text-[#745D46]">{"עדכון אחרון: מרץ 2026"}</EditableText>
    </LegalDocument>
  )
}
