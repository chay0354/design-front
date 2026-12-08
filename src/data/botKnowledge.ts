// Base knowledge for the assistant (pilot test)
// Simple, static TypeScript structure with no dynamic imports or external files.
// This file is intentionally decoupled from any UI. It can be expanded safely.

export type BotQa = {
  id: string
  question: string
  answer: string
}

// Initial smoke-test entry only. Add more items (up to the requested 15 parts)
// after confirming this compiles and deploys cleanly.
export const botKnowledge: BotQa[] = [
  {
    id: 'q1',
    question: 'מה כוללת חבילת העיצוב הבסיסית?',
    answer:
      'החבילה הבסיסית כוללת קולאז׳ השראה, רשימת פריטים ורכישה עצמית, וסקיצה להצבת אלמנטים עיקריים בחדר.'
  }
]
