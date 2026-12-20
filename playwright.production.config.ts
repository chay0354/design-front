import { defineConfig } from '@playwright/test'
import mocked from './playwright.mocked.config'

// Test the emitted, minified JS and CSS, not the Vite dev server. The studio
// previously looked correct in dev but lost its CSS in a production chunk.
export default defineConfig({
  ...mocked,
  webServer: {
    ...mocked.webServer,
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5174 --strictPort',
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'https://mock.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'mock-anon-key',
    },
  },
})
