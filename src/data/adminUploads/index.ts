/**
 * אחסון תכני אדמין בקבצים קבועים (קבצי TypeScript שמייצאים מחרוזת) ללא תלות בצד שרת.
 * שימוש בתשתית קיימת של Vite: import.meta.glob לאיסוף מודולים בזמן בנייה.
 * אין לייבא קובץ זה ללוגיקה העסקית של האתר; הוא מיועד לגיבוי/בדיקות/הטמעה עתידית.
 */

// אוספים את כל קבצי ה-TS בתיקייה (למעט index.ts) שמייצאים ברירת מחדל של מחרוזת
const modules = import.meta.glob('./*.ts', { eager: true }) as Record<string, { default: string }>;

// ממפה שם בסיסי ללא הסיומת (למשל 'part-01') אל תוכן הטקסט המלא
export const ADMIN_UPLOADS: Record<string, string> = Object.fromEntries(
  Object.entries(modules)
    .filter(([path]) => path !== './index.ts')
    .map(([path, mod]) => {
      const base = path.replace(/^\.\/(.*)\.ts$/, '$1');
      return [base, mod.default as string];
    })
);

export type AdminUploadKey = keyof typeof ADMIN_UPLOADS;
