import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * Add-on flows against a mocked design-back API and Supabase.
 * Run: npm run test:e2e:mocked
 */

const USER_ID = '11111111-1111-4111-8111-111111111111'

function fakeJwt() {
  const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, exp, role: 'authenticated', email: 'parent@example.com' })}.sig`
}

interface Profile {
  is_admin?: boolean
  children?: unknown[]
  purchased_packages?: string[]
}

async function signIn(page: Page, profile: Profile = {}) {
  const token = fakeJwt()
  const session = {
    access_token: token,
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: USER_ID,
      email: 'parent@example.com',
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
    },
  }
  await page.addInitScript((value) => {
    localStorage.setItem('sb-mock-auth-token', value)
    localStorage.setItem('pd_cookie_consent', 'accepted')
  }, JSON.stringify(session))

  await page.route('https://mock.supabase.co/rest/v1/petite_profiles**', (route) =>
    route.fulfill({
      json: [
        {
          id: USER_ID,
          email: 'parent@example.com',
          name: 'הורה',
          is_admin: profile.is_admin ?? false,
          purchased_packages: profile.purchased_packages ?? [],
          children: profile.children ?? [],
        },
      ],
    }),
  )
}

async function mockSupabase(page: Page) {
  await page.route('https://mock.supabase.co/**', (route: Route) => {
    const url = route.request().url()
    if (url.includes('/auth/v1/user')) return route.fulfill({ json: { id: USER_ID, email: 'parent@example.com' } })
    if (url.includes('/rest/v1/app_settings')) return route.fulfill({ json: [] })
    if (url.includes('/rest/v1/')) return route.fulfill({ json: [] })
    return route.fulfill({ json: {} })
  })
}

test.beforeEach(async ({ page }) => {
  await mockSupabase(page)
})

test('Design Builder guards its API from customer sessions', async ({ page }) => {
  await signIn(page)
  let calls = 0
  await page.route('**/api/admin/studio**', (r) => {
    calls++
    return r.fulfill({ json: {} })
  })
  await page.goto('/studio?builder=1')
  await expect(page).toHaveURL(/5174\/$/)
  expect(calls).toBe(0)
})

test('Design Builder mobile approvals, undo, lock and desktop restore', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, { is_admin: true })
  const items = ['מנורת ראטן', 'מנורת קיר', 'שטיח'].map((title, i) => ({
    title,
    id: String(i),
    kind: 'product',
    image: '/studio-icon-192.png',
    url: 'https://example.com/' + i,
    price: '25',
    supplier: 'shop',
    note: '',
    themeKeys: [],
  }))
  let state = { revision: '', workspace: null }
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => {
    if (r.request().method() === 'PUT') state = { ...r.request().postDataJSON(), revision: crypto.randomUUID() }
    return r.fulfill({ json: state })
  })
  await page.goto('/studio?builder=1')
  const root = page.locator('.db')
  const click = (name: string) => root.getByRole('button', { name, exact: true }).click()
  await click('אישור')
  await click('ביטול')
  await expect(root.getByText('מנורת ראטן', { exact: true })).toBeVisible()
  for (let i = 0; i < 3; i++) await click('אישור')
  await click('לוח עיצוב')
  await click('השלמת חדר אוטומטית')
  const pieces = root.locator('.db-canvas button')
  await expect(pieces).toHaveCount(2)
  await pieces.first().click()
  await click('נעילה')
  await click('חלופות')
  await click('הצעת חלופות מהספרייה')
  await click('אישור')
  await expect(root.getByRole('status')).toContainText('מסונכרן')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await click('לוח עיצוב')
  await expect(pieces).toHaveCount(2)
  await pieces.first().click()
  await expect(root.getByRole('button', { name: 'שחרור' })).toBeVisible()
})

test('Design Builder settings from admin apply on launch, setup stays reachable', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await signIn(page,{is_admin:true})
  let preferences
  await page.route('**/api/admin/**',r=>r.fulfill({json:{}}))
  await page.route('**/api/admin/studio',r=>r.fulfill({json:{items:[],folders:[],preferences}}))
  await page.route('**/api/admin/studio/builder',r=>r.fulfill({json:{revision:'',workspace:null}}))
  await page.route('**/api/admin/studio/preferences',r=>{
    expect(r.request().method()).toBe('PUT')
    preferences=r.request().postDataJSON()
    return r.fulfill({json:{preferences}})
  })
  await page.goto('/admin?tab=studio')
  await page.getByText('הגדרות PWA לכל מכשירי הסטודיו').click()
  await page.getByLabel('מסך פתיחה').selectOption('board')
  await page.getByLabel('רוחב קיר ללוח חדש').fill('405')
  await page.getByLabel('ספקים מועדפים').fill('IKEA')
  await page.getByRole('button',{name:'שמירת הגדרות הסטודיו'}).click()
  await expect(page.getByText(/נשמר. ההגדרות/)).toBeVisible()
  await page.getByRole('link',{name:'פתיחת מסך ההתקנה'}).click()
  await expect(page.getByText('אפליקציית הסטודיו')).toBeVisible()
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href','/studio.webmanifest')
  await page.goto('/studio')
  await expect(page.getByLabel('רוחב קיר בס״מ')).toHaveValue('405')
  await expect(page.locator('.db-canvas')).toBeVisible()
})

test('Design Builder preserves studio destination on login',async({page})=>{
  await page.goto('/studio?builder=1')
  await expect(page).toHaveURL(/\/login$/)
  expect(await page.evaluate(()=>history.state.usr.studio)).toBe('?builder=1')
})
