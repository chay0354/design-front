import { expect, test, type Page, type Route } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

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
  await page.route('**/api/rooms/design**', (route) => route.fulfill({ json: { revision: 0, choices: {}, profile: { scenario: 'existing', beds: [], wardrobe: 'keep', layout: 'keep', length: null, width: null, skip: false }, photo: null, missing: '', job: null, result: null, approved: null } }))
  const token = fakeJwt()
  const session = {
    access_token: token,
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: USER_ID, email: 'parent@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} },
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
  await page.route('**/api/checkout/freeze', route=>route.fulfill({json:{token:'integration-test-sealed-preview'}}))
})

test('referral link is recorded only after cookie consent', async ({ page }) => {
  const visits: unknown[] = []
  await page.route('**/api/referrals/visit', async (route) => {
    visits.push(route.request().postDataJSON())
    await route.fulfill({ json: { tracked: true } })
  })

  await page.goto('/?ref=maya')
  await expect(page).toHaveURL(/127\.0\.0\.1:5174\/$/)
  await expect(page.getByRole('button', { name: 'מאשרת' })).toBeVisible()
  expect(visits).toHaveLength(0)

  await page.getByRole('button', { name: 'מאשרת' }).click()
  await expect.poll(() => visits.length).toBe(1)
  expect(visits[0]).toMatchObject({ ref: 'maya' })
  const stored = await page.evaluate(() => localStorage.getItem('pd_referral'))
  expect(JSON.parse(stored!)).toMatchObject({ ref: 'maya' })
})

test('home page V9: sections in the approved order, both questionnaire CTAs, the gift CTA, header logo and the site footer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  // The site's own opening video stays (V9 approved a still of it), with one call to action.
  await expect(page.locator('main video').first()).toBeAttached()
  await expect(page.locator('header img[src*="logo-designed-to-grow"]').first()).toBeVisible()
  const order = await page.locator('main.pd-homepage > section').evaluateAll((els) => els.map((e) => e.className))
  expect(order).toEqual(['concept stone', 'process', 'worlds', 'mix', 'club stone', 'gift', 'next'])
  await expect(page.locator('[data-club-frame]')).toHaveCSS('border-top-width', '1px')
  await expect(page.locator('[data-growth-strip] .polaroid')).toHaveCount(3)
  // No old sections: no before/after slider, no consult band.
  await expect(page.getByRole('slider')).toHaveCount(0)
  await expect(page.locator('[data-consult-band]')).toHaveCount(0)
  // The arrow scrolls to the concept.
  await page.getByRole('button', { name: 'גלו את העולם של Petite Dreams' }).click()
  await expect(page.locator('#concept')).toBeInViewport()
  await page.locator('[data-home-cta="hero"]').click()
  await expect(page).toHaveURL(/\/questionnaire$/)
  await page.goto('/')
  await page.locator('[data-home-cta="next"]').click()
  await expect(page).toHaveURL(/\/questionnaire$/)
  await page.goto('/')
  await page.locator('[data-home-cta="gift"]').click()
  await expect(page).toHaveURL(/\/gift$/)
  await page.goto('/')
  await page.locator('footer').getByRole('link', { name: 'שובר מתנה' }).click()
  await expect(page).toHaveURL(/\/gift$/)
  // From any page: the menu goes straight to the questionnaire.
  await page.getByRole('button', { name: 'תפריט' }).click()
  await page.locator('header').getByRole('link', { name: 'העיצוב מתחיל כאן' }).click()
  await expect(page).toHaveURL(/\/questionnaire$/)
})

test('buying a gift voucher shows the voucher and WhatsApp share', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/vouchers/prices', (route) =>
    route.fulfill({ json: { maxPackages: 5, prices: { 1: 660, 2: 1188, 3: 1716, 4: 2244, 5: 2772 } } }),
  )
  let body: Record<string, unknown> | null = null
  await page.route('**/api/vouchers', async (route) => {
    body = route.request().postDataJSON()
    await route.fulfill({
      status: 201,
      json: {
        orderNumber: 1042,
        voucher: {
          id: 'v1',
          code: 'PD-7KQ4M9XA',
          packagesCount: 3,
          recipientNames: 'ליאב, ניר ואלון',
          recipientEmail: '',
          recipientPhone: '0501234567',
          giverName: 'סבא וסבתא',
          personalMessage: '',
          deliveryMethod: 'self',
          status: 'sent',
          redeemUrl: 'https://www.petite-dreams.com/gift/redeem/PD-7KQ4M9XA',
          shareUrl: 'https://www.petite-dreams.com/api/g/PD-7KQ4M9XA',
          whatsappText: '🎁 מתנה קטנה, חלומות גדולים!\nקוד השובר: PD-7KQ4M9XA',
        },
      },
    })
  })
  await page.route('**/api/vouchers/*/qr.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }))

  await page.goto('/gift')
  // Gift Checkout V15: 540 ₪ per package, 15% off each extra one.
  await page.route('**/api/vouchers/prices', (route) =>
    route.fulfill({ json: { maxPackages: 5, prices: { 1: 540, 2: 999, 3: 1458, 4: 1917, 5: 2376 } } }),
  )
  await page.reload()
  await expect(page.getByText('כמה חבילות עיצוב תרצו להעניק?')).toBeVisible()
  await page.getByRole('button', { name: 'הוספת כמות' }).click()
  await page.getByRole('button', { name: 'הוספת כמות' }).click()
  await expect(page.locator('[data-gift-count]')).toHaveText('3')
  await expect(page.locator('[data-gift-total]')).toContainText('1,458')
  await expect(page.getByText('הנחת חדרים נוספים (15%)')).toBeVisible()
  await expect(page.locator('[data-meet-ella="gift"]')).toBeVisible()

  await page.getByLabel('שם או שמות מקבלי המתנה').fill('ליאב, ניר ואלון')
  await page.getByLabel('שם מעניקי המתנה').fill('סבא וסבתא')
  // Direct delivery needs a valid recipient email.
  await page.getByRole('button', { name: 'המשך לתשלום' }).click()
  await expect(page.getByText('יש למלא כתובת מייל תקינה של מקבלי המתנה')).toBeVisible()

  await page.getByRole('radio', { name: 'שלחו אליי ואעביר בעצמי' }).check()
  // The preview card reads like a greeting card: "ל<names>," → the blessing → the giver's name.
  const card = page.locator('[data-gift-preview] [data-voucher-card]')
  await expect(card).toContainText('לליאב, ניר ואלון,')
  await expect(card).toContainText('סבא וסבתא')
  await expect(card).toContainText('קיבלתם במתנה')
  await expect(card).toContainText('3 חבילות עיצוב לחדרי ילדים')
  await expect(card).not.toContainText('באהבה')
  await expect(card).not.toContainText('₪')
  await page.getByRole('button', { name: 'המשך לתשלום' }).click()

  // 02 | Payment details
  await expect(page.getByRole('heading', { name: 'פרטי התשלום' })).toBeVisible()
  await expect(page.getByText('₪ 243')).toBeVisible()
  await page.getByRole('button', { name: /המשך לסיכום ההזמנה/ }).click()

  // 03 | Order summary: both short confirmations (the gift wording first), unchecked, required before paying.
  await expect(page.getByRole('heading', { name: 'סיכום ואישור ההזמנה' })).toBeVisible()
  await expect(page.getByText('שליחה לרוכש, להעברה עצמית')).toBeVisible()
  await expect(page.locator('[data-consent="gift-model"]')).toContainText('המתנה כוללת חבילת עיצוב דיגיטלית ליישום עצמאי וחברות ב-Petite Club')
  const pay = page.getByRole('button', { name: 'לתשלום ואישור ההזמנה' })
  await expect(pay).toBeDisabled()
  expect(body).toBeNull()
  await page.getByRole('checkbox').nth(0).check()
  await expect(pay).toBeDisabled()
  await page.getByRole('checkbox').nth(1).check()
  await pay.click()

  await expect(page.getByRole('heading', { name: 'המתנה שלכם בדרך!' })).toBeVisible()
  await expect(page.getByText('PD-7KQ4M9XA').first()).toBeVisible()
  expect(body).toMatchObject({ packagesCount: 3, deliveryMethod: 'self', giverName: 'סבא וסבתא', acceptedTerms: true, paymentOption: 'installments' })
  const wa = page.getByRole('link', { name: 'שיתוף בוואטסאפ' })
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/972501234567\?text=/)
})

test('redeeming a voucher starts the questionnaire with the voucher remembered', async ({ page }) => {
  await page.route('**/api/vouchers/PD-7KQ4M9XA', (route) =>
    route.fulfill({
      json: {
        valid: true,
        reason: null,
        code: 'PD-7KQ4M9XA',
        packagesCount: 3,
        packagesRemaining: 2,
        recipientNames: 'ליאב, ניר ואלון',
        giverName: 'סבא וסבתא',
        personalMessage: '',
      },
    }),
  )
  await page.route('**/api/vouchers/*/qr.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }))
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))

  await page.goto('/gift/redeem/PD-7KQ4M9XA')
  await expect(page.getByText('JUST FOR YOU')).toBeVisible()
  const card = page.locator('[data-voucher-card]')
  await expect(card).toContainText('לליאב, ניר ואלון,')
  await expect(card).toContainText('2 חבילות עיצוב לחדרי ילדים')
  await expect(card).toContainText('PD-7KQ4M9XA')
  await expect(page.getByRole('button', { name: 'שמירת השובר' })).toBeVisible()
  await expect(page.locator('main')).toContainText('שמירת השובר')
  await page.getByRole('button', { name: 'העיצוב מתחיל כאן' }).click()
  await expect(page).toHaveURL('/')
  expect(await page.evaluate(() => sessionStorage.getItem('pd_redeem_voucher'))).toBe('PD-7KQ4M9XA')
})

test('gift journey: the voucher is kept across tabs, applied by itself, and a fully covered order asks for no card', async ({ page, context }) => {
  const gift = { valid: true, reason: null, code: 'PD-7KQ4M9XA', packagesCount: 3, packagesRemaining: 3, recipientNames: 'משפחת כהן', giverName: 'הגר', personalMessage: '', validUntil: '2028-12-28T21:59:59Z' }
  const setup = async (p: Page) => {
    await mockSupabase(p)
    await signIn(p)
    await p.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
    await p.route('**/api/checkout/freeze', (route) => route.fulfill({ json: { token: 'integration-test-sealed-preview' } }))
    await p.route('**/api/vouchers/PD-7KQ4M9XA', (route) => route.fulfill({ json: gift }))
    await p.route('**/api/vouchers/*/qr.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }))
  }
  await setup(page)
  await page.goto('/gift/redeem/PD-7KQ4M9XA')
  await expect(page.locator('[data-voucher-card]')).toContainText('עד 28.12.2028')
  await page.getByRole('button', { name: 'העיצוב מתחיל כאן' }).click()
  // The home page first (Prelaunch 04), and from its own button to the questionnaire.
  await page.locator('[data-home-cta="hero"]').click()
  await expect(page.locator('[data-gift-banner]')).toContainText('3 חבילות עיצוב מחכות לכם במתנה')
  await expect(page.locator('[data-gift-banner]')).toContainText('למימוש עד 28.12.2028')

  // A new tab, as after confirming the sign-up email: the voucher is still there.
  const tab = await context.newPage()
  await setup(tab)
  const quotes: { voucherCode?: string }[] = []
  await tab.route('**/api/checkout/quote', (route) => {
    quotes.push(route.request().postDataJSON())
    return route.fulfill({
      json: {
        roomPrice: 540, subtotal: 540, discountTotal: 540, total: 0, couponApplied: false, couponSavings: 0, coupon: null, couponError: null, voucherError: null,
        voucherPackagesUsed: 1, voucher: { code: 'PD-7KQ4M9XA', packagesRemaining: 3, packagesCount: 3 },
        lines: [{ index: 0, listPrice: 540, discountType: '', discountAmount: 540, price: 0, paidByVoucher: true }],
      },
    })
  })
  let order: Record<string, unknown> | null = null
  await tab.route('**/api/checkout/orders', (route) => {
    order = route.request().postDataJSON()
    return route.fulfill({ status: 201, json: { order: { id: 'o1', orderNumber: 1001, total: 0, discountTotal: 540, voucherPackagesUsed: 1 }, items: [] } })
  })
  const rooms = [{ children: [{ name: 'נועה', gender: 'girl', age: 4 }], designGender: 'girl', ageChoice: null, theme: 'חד קרן וקשת בענן', colorPreference: '', wallDesignOption: 'paint' }]
  await tab.goto(`/checkout/x?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await tab.getByLabel('שם פרטי').fill('דנה')
  await tab.getByLabel('שם משפחה').fill('כהן')
  await tab.getByLabel('טלפון נייד').fill('0501234567')
  await tab.getByRole('button', { name: /המשך למימוש המתנה/ }).click()
  await expect(tab.getByRole('heading', { name: 'מימוש המתנה' })).toBeVisible()
  await expect(tab.getByText('המתנה מכסה חבילת עיצוב אחת בהזמנה הזו. יישארו בו 2 חבילות למימוש בהמשך.')).toBeVisible()
  await expect(tab.getByLabel('מספר כרטיס אשראי')).toHaveCount(0)
  expect(quotes[0].voucherCode).toBe('PD-7KQ4M9XA')
  await tab.getByRole('button', { name: /המשך לסיכום/ }).click()
  for (const box of await tab.getByRole('checkbox').all()) await box.check()
  await expect(tab.locator('[data-pay-summary]')).toContainText('המתנה מכסה חבילת עיצוב אחת')
  await expect(tab.locator('.v11-s09')).not.toContainText('לתשלום ואישור')
  if (process.env.SHOT) await tab.screenshot({ path: process.env.SHOT + '/gift-summary.png', fullPage: true })
  await tab.getByRole('button', { name: 'מימוש המתנה', exact: true }).click()
  await expect.poll(() => order).not.toBeNull()
  expect(order).toMatchObject({ voucherCode: 'PD-7KQ4M9XA', acceptedTotal: 0, requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) })
  await expect(tab.getByText('המתנה מומשה בהצלחה!')).toBeVisible()
  // Two packages are left, so the gift stays with the family; the server says how many on every page.
  expect(await tab.evaluate(() => localStorage.getItem('pd_redeem_voucher'))).toContain('PD-7KQ4M9XA')
})

test('personal area: a partly redeemed gift shows what is left and continues to the questionnaire', async ({ page }) => {
  await signIn(page, { purchased_packages: ['x'] })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/vouchers/mine', (route) => route.fulfill({ json: { vouchers: [{ code: 'PD-7KQ4M9XA', packagesCount: 3, packagesRemaining: 2, giverName: 'הגר', validUntil: '2028-12-28T21:59:59Z' }] } }))
  await page.route('**/api/vouchers/PD-7KQ4M9XA', (route) => route.fulfill({ json: { valid: true, packagesCount: 3, packagesRemaining: 2, giverName: 'הגר' } }))
  await page.goto('/account')
  const balance = page.locator('[data-gift-balance]')
  await expect(balance).toContainText('נותרו לכם 2 חבילות עיצוב במתנה')
  await expect(balance).toContainText('למימוש עד 28.12.2028')
  await balance.getByRole('button', { name: 'למימוש החבילה הבאה' }).click()
  await expect(page).toHaveURL(/\/questionnaire/)
  await expect(page.locator('[data-gift-banner]')).toContainText('2 חבילות')
})

const giftOf = (packagesCount: number, packagesRemaining: number) => ({ valid: true, reason: null, code: 'PD-7KQ4M9XA', packagesCount, packagesRemaining, recipientNames: 'משפחת כהן', giverName: 'הגר', validUntil: '2028-12-28T21:59:59Z' })
for (const width of [320, 390, 1280]) {
  test(`gift home strip at ${width}: the QR leads to the home page, live numbers, closing hides only the strip`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
    let gift: Record<string, unknown> = giftOf(3, 3)
    await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
    await page.route('**/api/vouchers/PD-7KQ4M9XA', (r) => r.fulfill({ json: gift }))
    await page.goto('/')
    await expect(page.locator('[data-home-cta="hero"]')).toBeVisible()
    await expect(page.locator('[data-home-gift]')).toHaveCount(0)

    await page.goto('/gift/start/PD-7KQ4M9XA')
    await expect(page).toHaveURL('/')
    const strip = page.locator('[data-home-gift]')
    await expect(strip).toHaveAttribute('data-home-gift', 'first')
    await expect(strip).toContainText('קיבלתם במתנה')
    await expect(strip).toContainText('3 חבילות עיצוב לחדרי ילדים')
    await expect(strip).toContainText('בואו לגלות את כל מה שמחכה לכם.')
    await expect(strip).not.toContainText(/PD-|₪|הגר|כהן/)
    // Between the header and the hero, which stay as they are.
    const at = (sel: string) => page.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)] })
    expect((await at('[data-home-gift]'))[1]).toBe((await at('.pd-homepage .hero'))[0])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/gift-home-${width}.png` })
    await strip.getByRole('button', { name: 'המשך לדף הבית' }).click()
    await expect.poll(async () => (await at('.pd-homepage .hero'))[0]).toBeLessThan(130)

    gift = giftOf(3, 2)
    await page.reload()
    await expect(strip).toContainText('המתנה שלכם ממשיכה')
    await expect(strip).toContainText('נותרו לכם 2 מתוך 3 חבילות עיצוב למימוש')
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/gift-home-left-${width}.png` })
    gift = giftOf(3, 1)
    await page.reload()
    await expect(strip).toContainText('נותרה לכם חבילת עיצוב אחת מתוך 3 למימוש')
    gift = giftOf(1, 1)
    await page.reload()
    await expect(strip).toContainText('חבילת עיצוב אחת לחדר ילדים')

    // Closed: only the strip. The gift is still there in the questionnaire, and its link brings the strip back.
    await strip.getByRole('button', { name: 'סגירת פס המתנה' }).click()
    await expect(strip).toHaveCount(0)
    await page.reload()
    await expect(page.locator('[data-home-cta="hero"]')).toBeVisible()
    await expect(strip).toHaveCount(0)
    await page.locator('[data-home-cta="hero"]').click()
    await expect(page.locator('[data-gift-banner]')).toBeVisible()
    await expect(page.locator('.preview-free')).toHaveText('בואו נמצא את העיצוב שלכם ונממש את המתנה.')
    await page.goto('/gift/start/PD-7KQ4M9XA')
    await expect(strip).toBeVisible()

    // Used up: no strip, no gift wording, and the link explains.
    gift = { valid: false, reason: 'used', code: 'PD-7KQ4M9XA' }
    await page.reload()
    await expect(strip).toHaveCount(0)
    await page.goto('/questionnaire')
    await expect(page.locator('.preview-free')).toHaveText('ללא התחייבות לרכישה.')
    await page.goto('/gift/start/PD-7KQ4M9XA')
    await expect(page.getByText(/כבר מומשו/)).toBeVisible()
    await expect(page.locator('main').getByRole('link', { name: 'יצירת קשר' })).toBeVisible()
  })
}

test('gift page: no empty shekel sign and no guessed price while loading, nothing moves, and a failed load can be retried', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
  let answer: 'wait' | 'fail' | 'ok' = 'wait'
  let release = () => {}
  await page.route('**/api/vouchers/prices', async (r) => {
    if (answer === 'wait') await new Promise<void>((done) => { release = done })
    if (answer === 'fail') return r.fulfill({ status: 500, json: { error: 'x' } })
    return r.fulfill({ json: { maxPackages: 5, prices: { 1: 540, 2: 999, 3: 1458 } } })
  })
  await page.goto('/gift')
  const next = page.getByRole('button', { name: 'המשך לתשלום' })
  await expect(next).toBeDisabled()
  const seen = () => page.locator('main').evaluate((m) => (m as HTMLElement).innerText)
  expect(await seen()).not.toContain('₪')
  const place = () => page.locator('.quantity').evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY))
  const before = await place()
  answer = 'ok'
  release()
  await expect(next).toBeEnabled()
  await expect(page.locator('.unit-price')).toContainText('או 540 ₪ בתשלום אחד')
  expect(Math.abs((await place()) - before)).toBeLessThanOrEqual(1)
  for (const [press, total, monthly] of [['', '540', '90'], ['הוספת כמות', '999', '166.5'], ['הוספת כמות', '1,458', '243'], ['הפחתת כמות', '999', '166.5'], ['הפחתת כמות', '540', '90']]) {
    if (press) await page.getByRole('button', { name: press }).click()
    await expect(page.locator('[data-gift-total]')).toContainText(total)
    await expect(page.locator('.order-summary')).toContainText(`או 6 תשלומים של ${monthly}`)
  }
  await expect(page.getByRole('button', { name: 'הפחתת כמות' })).toBeDisabled()
  answer = 'fail'
  await page.reload()
  await expect(page.locator('[data-prices-failed]')).toBeVisible()
  await expect(next).toBeDisabled()
  answer = 'ok'
  await page.getByRole('button', { name: 'ניסיון נוסף' }).click()
  await expect(next).toBeEnabled()
})

test('a studio gift for one room of two: the free room is named, and the other is bought only after an explicit yes', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/events', (r) => r.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout/freeze', (r) => r.fulfill({ json: { token: 'integration-test-sealed-preview' } }))
  await page.route('**/api/checkout/quote', (r) => {
    const code = r.request().postDataJSON().voucherCode
    const line = (index: number, free: boolean) => ({ index, listPrice: 540, discountType: index ? 'sibling' : '', discountAmount: free ? 540 : index ? 81 : 0, price: free ? 0 : index ? 459 : 540, paidByVoucher: free })
    return r.fulfill({ json: { roomPrice: 540, subtotal: 1080, discountTotal: code ? 621 : 81, total: code ? 459 : 999, couponApplied: false, couponSavings: 0, coupon: null, couponError: null, voucherError: null, voucherPackagesUsed: code ? 1 : 0, voucher: code ? { code, studio: true, packagesRemaining: 1, packagesCount: 1 } : null, lines: [line(0, Boolean(code)), line(1, false)] } })
  })
  const orders: Record<string, unknown>[] = []
  await page.route('**/api/checkout/orders', (r) => { orders.push(r.request().postDataJSON()); return r.fulfill({ status: 201, json: { order: { id: 'o1', orderNumber: 1001, total: 459, discountTotal: 621, voucherPackagesUsed: 1 }, items: [] } }) })
  const room = (name: string) => ({ children: [{ name, gender: 'girl', age: 4 }], designGender: 'girl', ageChoice: null, theme: 'חד קרן וקשת בענן', colorPreference: '', wallDesignOption: 'paint' })
  await page.goto(`/checkout/x?rooms=${encodeURIComponent(JSON.stringify([room('נועה'), room('מאיה')]))}`)
  await page.getByLabel('שם פרטי').fill('דנה')
  await page.getByLabel('שם משפחה').fill('כהן')
  await page.getByLabel('טלפון נייד').fill('0501234567')
  await page.getByRole('button', { name: /המשך לתשלום/ }).click()
  await page.getByText('יש לכם קוד מתנה?').click()
  await page.getByLabel('קוד מתנה').fill('pd-gift2345')
  await page.getByRole('button', { name: 'מימוש קוד' }).click()
  await expect(page.locator('[data-discounts]')).toContainText('מתנה מטעם הסטודיו')
  await expect(page.locator('[data-gift-extra]')).toContainText('בחרתם חדר אחד נוסף, מעבר למתנה')
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()
  const pay = page.getByRole('button', { name: 'לתשלום ואישור ההזמנה' })
  await page.locator('[data-consent="design-model"]').click()
  await page.locator('[data-consent="terms"]').click({ position: { x: 2, y: 2 } })
  await expect(pay).toBeDisabled()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/gift-extra.png', fullPage: true })
  await page.locator('[data-consent="extra-rooms"]').click()
  await pay.dblclick()
  await expect.poll(() => orders.length).toBe(1)
  expect(orders[0]).toMatchObject({ acceptedTotal: 459, voucherCode: 'PD-GIFT2345' })
})

test('expired and cancelled vouchers say so and cannot start', async ({ page }) => {
  for (const [reason, text] of [['expired', 'תוקף השובר הזה הסתיים'], ['cancelled', 'השובר הזה אינו פעיל עוד']]) {
    await page.route('**/api/vouchers/PD-NOPE2345', (route) => route.fulfill({ json: { valid: false, reason } }))
    await page.goto('/gift/redeem/PD-NOPE2345')
    await expect(page.getByText(text)).toBeVisible()
    await expect(page.locator('main').getByRole('button', { name: 'העיצוב מתחיל כאן' })).toHaveCount(0)
  }
})

test('an invalid voucher link explains why', async ({ page }) => {
  await page.route('**/api/vouchers/PD-NOPE2345', (route) => route.fulfill({ json: { valid: false, reason: 'used' } }))
  await page.goto('/gift/redeem/PD-NOPE2345')
  await expect(page.getByText(/כל חבילות העיצוב שבשובר הזה כבר מומשו/)).toBeVisible()
  await expect(page.locator('main').getByRole('link', { name: 'יצירת קשר' })).toHaveAttribute('href', /^mailto:/)
})

test('checkout: coupon errors, coupon applied, and the order goes to the server', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout/quote', async (route) => {
    const { couponCode } = route.request().postDataJSON() as { couponCode?: string }
    const base = {
      roomPrice: 660,
      subtotal: 660,
      voucherPackagesUsed: 0,
      voucher: null,
      voucherError: null,
    }
    if (couponCode === 'WRONG') {
      return route.fulfill({
        json: {
          ...base,
          lines: [{ index: 0, listPrice: 660, discountType: '', discountAmount: 0, price: 660, paidByVoucher: false }],
          discountTotal: 0,
          total: 660,
          couponApplied: false,
          couponSavings: 0,
          coupon: null,
          couponError: { code: 'not_found', message: 'קוד הקופון לא קיים' },
        },
      })
    }
    if (couponCode === 'MAYA15') {
      return route.fulfill({
        json: {
          ...base,
          lines: [{ index: 0, listPrice: 660, discountType: 'coupon', discountAmount: 99, price: 561, paidByVoucher: false }],
          discountTotal: 99,
          total: 561,
          couponApplied: true,
          couponSavings: 99,
          coupon: { code: 'MAYA15', discountPercent: 15 },
          couponError: null,
        },
      })
    }
    return route.fulfill({
      json: {
        ...base,
        lines: [{ index: 0, listPrice: 660, discountType: '', discountAmount: 0, price: 660, paidByVoucher: false }],
        discountTotal: 0,
        total: 660,
        couponApplied: false,
        couponSavings: 0,
        coupon: null,
        couponError: null,
      },
    })
  })
  let order: Record<string, unknown> | null = null
  await page.route('**/api/checkout/orders', async (route) => {
    order = route.request().postDataJSON()
    await route.fulfill({
      status: 201,
      json: {
        order: { id: 'o1', orderNumber: 1001, total: 561, discountTotal: 99, voucherPackagesUsed: 0 },
        items: [{ id: 'i1', roomId: 'r1', packageId: 'x' }],
      },
    })
  })

  const rooms = [
    {
      children: [
        { name: 'נועה', gender: 'girl', age: 4 },
        { name: 'אייר', gender: 'boy', age: 8 },
      ],
      designGender: 'unisex',
      ageChoice: { type: 'child', childIndex: 0 },
      theme: 'קרקס וקסם',
      colorPreference: '',
      wallDesignOption: 'paint',
    },
  ]
  await page.goto(`/checkout/x?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  // Step 1: contact details.
  await expect(page.getByRole('heading', { name: 'פרטי הקשר שלכם' })).toBeVisible()
  await page.getByLabel('שם פרטי').fill('דנה')
  await page.getByLabel('שם משפחה').fill('לוי')
  await page.getByLabel('טלפון נייד').fill('0501234567')
  await page.getByRole('button', { name: /המשך לתשלום/ }).click()

  // Step 2: payment — coupon errors, then a valid coupon.
  await expect(page.getByRole('heading', { name: 'פרטי התשלום' })).toBeVisible()
  await page.getByText('יש לכם קוד הטבה?').click()
  await page.getByPlaceholder('קוד הטבה').fill('wrong')
  await page.getByRole('button', { name: 'החלה', exact: true }).first().click()
  await expect(page.getByText('קוד הקופון לא קיים')).toBeVisible()

  await page.getByPlaceholder('קוד הטבה').fill('maya15')
  await page.getByRole('button', { name: 'החלה', exact: true }).first().click()
  await expect(page.getByText('MAYA15', { exact: true })).toBeVisible()
  await expect(page.getByText('−99 ₪').first()).toBeVisible()

  // Step 3: summary, both confirmations, then the order goes to the server.
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: /לתשלום ואישור ההזמנה/ }).click()

  await expect.poll(() => order).not.toBeNull()
  expect(order).toMatchObject({
    couponCode: 'MAYA15',
    rooms: [
      {
        displayName: 'נועה ואייר',
        designGender: 'unisex',
        designAge: 4,
        ageGroup: '3-5',
        ageTrack: 'child',
        children: [
          { name: 'נועה', age: 4, gender: 'girl' },
          { name: 'אייר', age: 8, gender: 'boy' },
        ],
      },
    ],
  })
})

test('personal area: replaced packages move to the archive', async ({ page }) => {
  const roomId = '22222222-2222-4222-8222-222222222222'
  await signIn(page, {
    purchased_packages: ['flowers-dream-garden-girl-0-2-warm-natural', 'fairies-magic-forest-girl-3-5-warm-natural'],
    children: [
      { name: 'נועה', age: 2, packageId: 'flowers-dream-garden-girl-0-2-warm-natural', purchaseDate: '2025-01-10T10:00:00Z', gender: 'girl', theme: 'פרחים וגן חלומי', roomId, orderItemId: 'item-old', archivedAt: '2026-11-01T10:00:00Z', roomChildren: [{ name: 'נועה', age: 2, gender: 'girl' }] },
      { name: 'נועה', age: 3, packageId: 'fairies-magic-forest-girl-3-5-warm-natural', purchaseDate: '2026-11-01T10:00:00Z', gender: 'girl', theme: 'פיות ויער קסום', roomId, roomChildren: [{ name: 'נועה', age: 3, gender: 'girl' }] },
    ],
  })
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'החדר של נועה' })).toBeVisible()
  await expect(page.getByText('פיות ויער קסום')).toBeVisible()
  await expect(page.getByText('פרחים וגן חלומי')).toHaveCount(0)

  await page.getByRole('button', { name: /ארכיון החדרים שלי \(1\)/ }).click()
  // Design Archive V3: collection name, age at purchase, year, swatches, link and ⋯ menu.
  await expect(page.getByRole('heading', { name: 'ארכיון חבילות העיצוב שלי' })).toBeVisible()
  const card = page.locator('[data-archive-card]')
  await expect(card).toHaveCount(1)
  await expect(card.locator('[data-archive-age]')).toHaveText('גיל בעת הרכישה: 2')
  await expect(card.getByText('נרכשה בשנת 2025')).toBeVisible()
  await card.getByRole('button', { name: /אפשרויות/ }).click()
  await expect(card.getByRole('menuitem', { name: 'בחירה בחבילה זו לחדר' })).toBeVisible()
  await card.getByRole('button', { name: /אפשרויות/ }).click()

  // The archived package opens with the content exactly as it was bought.
  await page.route('https://mock.supabase.co/rest/v1/order_items**', (route) =>
    route.fulfill({
      json: {
        package_id: 'flowers-dream-garden-girl-0-2-warm-natural',
        wall_design_option: 'paint',
        package_snapshot: {
          name: 'חבילת פרחים — כפי שנרכשה',
          shoppingCategories: [
            { category: 'טקסטיל', items: [{ name: 'כרית מקורית מהרכישה', link: 'https://he.aliexpress.com/item/1.html', image: '' }] },
          ],
        },
      },
    }),
  )
  await page.getByRole('button', { name: 'לחבילת העיצוב ←' }).click()
  await expect(page).toHaveURL(/\?item=item-old/)
  await expect(page.getByText('כרית מקורית מהרכישה')).toBeVisible()
})

test('admin: dashboard, influencers, vouchers and links tabs load', async ({ page }) => {
  await signIn(page, { is_admin: true })
  const emptyStats = {
    from: '2026-10-24T00:00:00.000Z',
    to: '2026-11-23T00:00:00.000Z',
    granularity: 'day',
    sales: {
      totalPurchases: 12, packageOrders: 10, voucherOrders: 2, uniqueBuyers: 9, revenue: 7920, voucherRevenue: 1320,
      averageOrder: 660, packagesSold: 14, firstPackagePurchases: 8, upgradePurchases: 2, multiRoomOrders: 3,
      siblingDiscountOrders: 3, couponOrders: 4, voucherRedemptionOrders: 1, newPackageRevenue: 5280, upgradeRevenue: 1320,
      topPackages: [{ name: 'ספארי', count: 5 }], byTheme: [{ name: 'ספארי', count: 5 }], byColor: [{ name: 'חמים', count: 6 }],
    },
    children: {
      childrenEntered: 30, childrenPurchased: 17, byAge: { 2: 5, 4: 7 }, byAgeBucket: [{ name: '0–2', id: '0-2', count: 5 }],
      byGender: { boy: 14, girl: 16 }, themesByAgeGroup: { '0-2': [{ name: 'ספארי', count: 3 }] },
      themesByGender: { boy: [{ name: 'חלל', count: 4 }] }, purchasedByAgeBucket: [{ name: '0–2', id: '0-2', count: 4 }], crossAgeRooms: 1,
    },
    rooms: { roomsPurchased: 13, sharedRooms: 4, familiesMultipleRooms: 3, returningCustomers: 2, upgradesForExistingRooms: 2, archivedPackages: 2 },
    questionnaire: { started: 80, completed: 40, reachedCart: 25, purchased: 10, conversionRate: 12.5, dropOffSteps: [{ name: 'theme', count: 12 }] },
    series: [{ key: '2026-11-21', orders: 2, revenue: 1320, packages: 2 }, { key: '2026-11-22', orders: 1, revenue: 660, packages: 1 }],
    previous: null,
  }
  await page.route('**/api/admin/stats?**', (route) => route.fulfill({ json: emptyStats }))
  await page.route('**/api/admin/influencers', (route) =>
    route.fulfill({
      json: {
        influencers: [
          {
            id: 'inf1', name: 'מאיה', email: 'maya@example.com', phone: '', instagram: '@maya', notes: '', referral_slug: 'maya',
            referralUrl: 'https://www.petite-dreams.com/?ref=maya', commission_percent: 10, active: true, linkVisits: 40,
            coupons: [{ id: 'c1', code: 'MAYA15', influencer_id: 'inf1', discount_percent: 15, valid_from: null, valid_until: null, max_uses: null, active: true, description: '' }],
            stats: { orders: 5, paidOrders: 4, cancelledOrders: 1, sales: 2244, viaCoupon: 3, viaLink: 1, commission: 224.4, commissionPaid: 0, commissionDue: 224.4 },
          },
        ],
      },
    }),
  )
  await page.route('**/api/admin/coupons', (route) =>
    route.fulfill({ json: { coupons: [{ id: 'c1', code: 'MAYA15', influencer_id: 'inf1', influencer: { id: 'inf1', name: 'מאיה' }, discount_percent: 15, valid_from: null, valid_until: null, max_uses: null, active: true, description: '', uses: 4 }] } }),
  )
  await page.route('**/api/admin/vouchers', (route) =>
    route.fulfill({
      json: {
        vouchers: [
          {
            id: 'v1', code: 'PD-7KQ4M9XA', packagesCount: 3, packagesRedeemed: 1, packagesRemaining: 2, recipientNames: 'ליאב, ניר ואלון',
            recipientEmail: 'family@example.com', recipientPhone: '', giverName: 'סבא וסבתא', personalMessage: '', deliveryMethod: 'email',
            status: 'partially_redeemed', redeemUrl: 'https://www.petite-dreams.com/gift/redeem/PD-7KQ4M9XA', buyerName: 'סבתא',
            buyerEmail: 'grandma@example.com', pricePaid: 1716, createdAt: '2026-11-20T10:00:00Z', sentAt: '2026-11-20T10:00:00Z',
            redemptions: [{ orderId: 'o1', packagesUsed: 1, createdAt: '2026-11-21T10:00:00Z' }],
          },
        ],
      },
    }),
  )
  await page.route('**/api/admin/links', (route) =>
    route.fulfill({
      json: {
        links: [
          { id: 'l1', package_id: 'p1', package_name: 'ספארי', category: 'טקסטיל', item_name: 'כרית נוי 1', url: 'https://he.aliexpress.com/item/1.html', status: 'broken', http_status: 404, problem: 'השרת החזיר שגיאה 404', first_failed_at: '2026-11-15T05:00:00Z', last_checked_at: '2026-11-22T05:00:00Z', handled_at: null },
          { id: 'l2', package_id: 'p1', package_name: 'ספארי', category: 'טקסטיל', item_name: 'שטיח', url: 'https://he.aliexpress.com/item/2.html', status: 'ok', http_status: 200, problem: '', first_failed_at: null, last_checked_at: '2026-11-22T05:00:00Z', handled_at: null },
        ],
        counts: { ok: 1, broken: 1, unverified: 0, total: 2 },
        lastRun: { started_at: '2026-11-22T05:00:00Z', finished_at: '2026-11-22T05:01:00Z', total_links: 2, checked_links: 2, ok_count: 1, broken_count: 1, unverified_count: 0, report_sent_at: null },
        activeRun: null,
      },
    }),
  )

  await page.goto('/admin')
  await expect(page.getByText('לקוחות רוכשים ייחודיים')).toBeVisible()
  await expect(page.getByText('₪7,920').first()).toBeVisible()
  await expect(page.getByText('נושא').first()).toBeVisible()

  await page.getByRole('button', { name: 'משפיעניות וקופונים' }).click()
  await expect(page.getByRole('heading', { name: 'מאיה' })).toBeVisible()
  await expect(page.getByText('MAYA15').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'סימון עמלה כשולמה' })).toBeVisible()

  await page.getByRole('button', { name: 'שוברי מתנה' }).click()
  // The list shows only the end of a code; the whole code is copied on purpose.
  await expect(page.locator('[data-voucher-code]')).toHaveText('PD-••••9XA')
  await expect(page.getByRole('article').getByText('מומש חלקית')).toBeVisible()

  await page.getByRole('button', { name: 'קישורים שבורים' }).click()
  await expect(page.getByText('כרית נוי 1')).toBeVisible()
  await expect(page.getByText('שטיח')).toHaveCount(0)
  await page.getByRole('button', { name: 'החלפה ידנית' }).click()
  await expect(page.getByPlaceholder('https://...')).toBeVisible()
})

async function openRoomRedesign(page: Page, ages: [number, number]) {
  const roomId = '33333333-3333-4333-8333-333333333333'
  await signIn(page, {
    purchased_packages: ['flowers-dream-garden-girl-0-2-warm-natural'],
    children: [
      {
        name: 'נועה ואייר',
        age: ages[0],
        packageId: 'flowers-dream-garden-girl-0-2-warm-natural',
        purchaseDate: new Date().toISOString(),
        gender: 'unisex',
        roomId,
        roomChildren: [
          { name: 'נועה', age: ages[0], gender: 'girl' },
          { name: 'אייר', age: ages[1], gender: 'boy' },
        ],
      },
    ],
  })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.goto(`/questionnaire?roomId=${roomId}`)
  // Screen 03 stays clean as approved; that the old design is kept is said in the order summary.
  await expect(page.locator('[data-known-kids]')).toBeVisible()
  // QA-03: the children are known from the profile, so their names, genders and ages are not asked again.
  await expect(page.locator('[data-known-kids]')).toContainText('נועה')
  await expect(page.locator('[data-known-kids]')).toContainText('לפי הפרופיל המשפחתי')
  await expect(page.getByRole('heading', { name: /איך נעצב את/ })).toBeVisible()
  await page.getByRole('button', { name: /חדר ניטרלי/ }).click()
  await page.getByRole('button', { name: /^המשך/ }).click()
}

test('shared room, neighbouring ages: family picks whose age the design follows', async ({ page }) => {
  await openRoomRedesign(page, [2, 4])
  // Close ages: a "whose age" step, still inside stage 3 of the 5 stages.
  await expect(page.getByRole('heading', { name: /לפי איזה גיל נבחר את נושא העיצוב/ })).toBeVisible()
  await expect(page.locator('[data-progress="3/5"]')).toBeVisible()
})

test('shared room, ages 3 and 5: same catalog group, no duplicate age question', async ({ page }) => {
  await openRoomRedesign(page, [3, 5])
  await expect(page.getByRole('heading', { name: /לפי איזה גיל נבחר את נושא העיצוב/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'איזה נושא נועה ואייר אוהבים?' })).toBeVisible()
  await expect(page.getByText('נושאים שמתאימים לנועה ואייר')).toBeVisible()
  await expect(page.getByText(/לגילאי 3/)).toHaveCount(0)
  await expect(page.locator('[data-progress="4/5"]')).toBeVisible()
})

test('shared room, ages far apart: goes straight to cross-age themes', async ({ page }) => {
  await openRoomRedesign(page, [2, 7])
  // No "whose age" step: straight to the cross-age themes (stage 4).
  await expect(page.getByRole('heading', { name: 'נושאים חוצי גילאים לחדר של נועה ואייר' })).toBeVisible()
  await expect(page.locator('[data-progress="4/5"]')).toBeVisible()
  await expect(page.getByText('נושאים חוצי גילאים, שמתאימים לחדר משותף.')).toBeVisible()
})

test('application guides edited in admin open as their own page', async ({ page }) => {
  // The toolkit shows the guides that fit the rooms the family bought.
  const packageId = 'dinosaurs-boy-3-5-warm-natural'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', roomId: '77777777-7777-4777-8777-777777777777', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  // Guides come from the server, which checks the purchase (no public copy of the content).
  await page.route('**/api/rooms/guides', (route) =>
    route.fulfill({
      json: {
        entitled: true,
        ageGroups: ['3-5'],
        videos: [],
        guides: [
          { id: 'checklist', title: 'צ׳ק ליסט לביצוע', subtitle: 'לפני שמתחילים', summary: 'תקציר', body: 'פסקה ראשונה.\n\n- למדוד את הקיר\n- לקנות צבע' },
          { id: 'corners', title: 'פינות', subtitle: '', summary: '', body: '' },
        ],
      },
    }),
  )
  await page.goto('/account')
  await page.getByRole('button', { name: /צ׳ק ליסט לביצוע/ }).click()
  await expect(page).toHaveURL(/\/guides\/checklist$/)
  await expect(page.getByRole('heading', { name: 'צ׳ק ליסט לביצוע' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'למדוד את הקיר' })).toBeVisible()
  // QA-14: no download, print or share of a guide.
  await expect(page.getByRole('button', { name: /הורדה|PDF|שיתוף|הדפסה/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /הורדה|PDF|שיתוף/ })).toHaveCount(0)
})

test('QA-14: without a purchase a guide shows only its title; signed out it asks to sign in', async ({ page }) => {
  await signIn(page, { purchased_packages: [], children: [] })
  await page.route('**/api/rooms/guides', (route) =>
    route.fulfill({ json: { entitled: false, ageGroups: [], videos: [], guides: [{ id: 'checklist', title: 'צ׳ק ליסט לביצוע', subtitle: '', summary: '', body: '', locked: true }] } }),
  )
  await page.goto('/guides/checklist')
  await expect(page.locator('[data-guide-locked]')).toContainText('לאחר רכישת חבילת עיצוב')
  await expect(page.getByRole('listitem')).toHaveCount(0)
})

test('personal area groups several children into one room card', async ({ page }) => {
  const roomA = '44444444-4444-4444-8444-444444444444'
  const roomB = '55555555-5555-4555-8555-555555555555'
  await signIn(page, {
    purchased_packages: [
      'flowers-dream-garden-girl-0-2-warm-natural',
      'fairies-magic-forest-girl-3-5-warm-natural',
    ],
    children: [
      {
        name: 'אייר וטל',
        age: 4,
        packageId: 'flowers-dream-garden-girl-0-2-warm-natural',
        purchaseDate: '2025-01-10T10:00:00Z',
        gender: 'unisex',
        theme: 'פרחים וגן חלומי',
        roomId: roomA,
        orderItemId: 'item-shared',
        roomChildren: [
          { name: 'אייר', age: 4, gender: 'girl' },
          { name: 'טל', age: 6, gender: 'boy' },
        ],
      },
      {
        name: 'ארד',
        age: 4,
        packageId: 'fairies-magic-forest-girl-3-5-warm-natural',
        purchaseDate: '2026-02-10T10:00:00Z',
        gender: 'boy',
        theme: 'יער קסום',
        roomId: roomB,
        orderItemId: 'item-solo',
        roomChildren: [{ name: 'ארד', age: 4, gender: 'boy' }],
      },
    ],
  })

  // The package page checks the exact order line of the room.
  await page.route('https://mock.supabase.co/rest/v1/order_items**', (route) => {
    const url = route.request().url()
    const packageId = url.includes('item-shared') ? 'flowers-dream-garden-girl-0-2-warm-natural' : 'fairies-magic-forest-girl-3-5-warm-natural'
    return route.fulfill({ json: { package_id: packageId, wall_design_option: 'paint', package_snapshot: null } })
  })
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'האזור האישי שלי' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'החדר של אייר וטל' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'החדר של ארד' })).toBeVisible()
  await expect(page.getByRole('button', { name: /לניהול החדרים ועדכון החלוקה/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /לגלות את העיצוב הבא/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /לעיצוב חדר ילדים נוסף/ }).first()).toBeVisible()
  // QA-04: each offer shows its price (server prices: 486 / 513 instead of 540).
  await expect(page.getByText('10% הנחה לחידוש חדר קיים - 486 ₪ במקום 540 ₪.')).toBeVisible()
  await expect(page.getByText('5% הנחה ברכישת חבילת עיצוב נוספת - 513 ₪ במקום 540 ₪.')).toBeVisible()
  await expect(page.locator('[data-meet-ella="full"]')).toBeVisible()

  // ⋯ under each room → "העברת העיצוב לארכיון" → confirm (X cancels, nothing is sent).
  let archived: { url: string; body: unknown } | null = null
  await page.route('**/api/rooms/*/archive', (route) => {
    archived = { url: route.request().url(), body: route.request().postDataJSON() }
    return route.fulfill({ json: { ok: true } })
  })
  await page.getByRole('button', { name: 'אפשרויות נוספות: החדר של ארד' }).click()
  await page.getByRole('menuitem', { name: 'העברת העיצוב לארכיון' }).click()
  const dialog = page.getByRole('dialog', { name: 'מעבירים את העיצוב של ארד לארכיון?' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('תישמר בארכיון')
  await expect(dialog.getByRole('button', { name: /לשדרוג החדר של ארד/ })).toBeVisible()
  await dialog.getByRole('button', { name: 'ביטול' }).first().click()
  await expect(dialog).toBeHidden()
  expect(archived).toBeNull()
  await page.getByRole('button', { name: 'אפשרויות נוספות: החדר של ארד' }).click()
  await page.getByRole('menuitem', { name: 'העברת העיצוב לארכיון' }).click()
  await dialog.getByRole('button', { name: 'העברה לארכיון' }).click()
  await expect.poll(() => archived).not.toBeNull()
  expect(archived!.url).toContain(`/api/rooms/${roomB}/archive`)
  expect(archived!.body).toEqual({ orderItemId: 'item-solo' })
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: 'ארגז כלים לביצוע מושלם' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'יסודות החדר' })).toBeVisible()

  await page.getByRole('button', { name: /לחבילת העיצוב/ }).first().click()
  await expect(page).toHaveURL(/\/package\//)
  // Wait for the package page itself (the room cards of the account page may still be on screen for a moment).
  await expect(page.getByRole('heading', { name: 'קונספט העיצוב' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'החדר של אייר וטל', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'רשימת הקניות שלי' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'הפתקים שלי' })).toBeVisible()
  await page.getByRole('link', { name: /חזרה לאזור האישי/ }).first().click()
  await expect(page).toHaveURL(/\/account$/)

  // QA 22.12: "Growing Together" and the old wizard both lead into My Family (one management place).
  await page.getByRole('button', { name: /לגלות את העיצוב הבא/ }).click()
  await expect(page).toHaveURL(/\/account\/family$/)
  const shared = page.locator(`[data-family-room="${roomA}"]`)
  await expect(shared.getByRole('heading', { name: 'החדר של אייר וטל' })).toBeVisible()
  // A shared room: only here may an assignment be removed.
  await shared.getByRole('button', { name: 'עדכון הרכב החדר' }).click()
  await expect(page.locator('[data-family-compose]').getByRole('button', { name: 'הסרת שיוך' })).toHaveCount(2)
  await page.goBack()
  await page.locator(`[data-family-room="${roomA}"]`).getByRole('button', { name: 'עדכון העיצוב' }).click()
  await expect(page.locator('[data-family-update]')).toContainText('העיצוב הקיים נשמר עד לאישור השינוי.')
  await page.getByRole('button', { name: /להתאמת העיצוב הבא/ }).click()
  await expect(page.locator('[data-family-ready]')).toContainText('הפרטים שלכם כבר שמורים')
  await page.getByRole('button', { name: /להתאמת העיצוב הבא/ }).click()
  await expect(page).toHaveURL(new RegExp(`/questionnaire\\?roomId=${roomA}`))
  await expect(page.locator('[data-known-kids]')).toContainText('אייר')
})

test('package preview after the questionnaire matches the new design', async ({ page }) => {
  await page.route('**/api/checkout/quote', (route) => route.fulfill({ json: { total: 540 } }))
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  const rooms = [
    { children: [{ name: 'ארד', gender: 'boy', age: 5 }], designGender: 'boy', ageChoice: null, theme: "גיבורי על ג'וניור", colorPreference: 'אפורים אלגנטיים 🌫️', wallDesignOption: 'paint' },
  ]
  await page.goto(`/preview/recommended?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await expect(page.getByRole('heading', { name: 'העיצוב שבחרנו לארד' })).toBeVisible()
  await expect(page.getByText("חבילת גיבורי על ג'וניור לגיל 5")).toBeVisible()
  await expect(page.getByRole('heading', { name: 'אפורים אלגנטיים', exact: true })).toBeVisible()
  await expect(page.locator('[data-locked-reveal]')).toBeVisible()
  // V12: the shekel sign on the left of the number, English + Hebrew collection name.
  await expect(page.locator('[data-monthly]')).toHaveText('₪ 90')
  await expect(page.getByText(/או ₪ 540 בתשלום אחד/)).toBeVisible()
  await expect(page.locator('.preview-collection')).toHaveText('Junior Superheroes')
  await expect(page.locator('.collection-he')).toHaveText("גיבורי על ג'וניור")
  await page.getByRole('button', { name: /לרכישת חבילת העיצוב/ }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('checkout: the order cannot be completed until both "ידוע לי כי" confirmations are checked', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/consult/config', (route) => route.fulfill({ json: { enabled: true, price: 290, meetingMinutes: 20, eligibilityDays: 90 } }))
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout/quote', (route) =>
    route.fulfill({
      json: {
        roomPrice: 660, subtotal: 660, discountTotal: 0, total: 660, couponApplied: false, couponSavings: 0,
        voucherPackagesUsed: 0, coupon: null, couponError: null, voucher: null, voucherError: null,
        lines: [{ index: 0, listPrice: 660, discountType: '', discountAmount: 0, price: 660, paidByVoucher: false }],
      },
    }),
  )
  let order: Record<string, unknown> | null = null
  await page.route('**/api/checkout/orders', async (route) => {
    order = route.request().postDataJSON()
    await route.fulfill({
      status: 201,
      json: { order: { id: 'o1', orderNumber: 1001, total: 660, discountTotal: 0, voucherPackagesUsed: 0 }, items: [] },
    })
  })
  const rooms = [
    { children: [{ name: 'נועה', gender: 'girl', age: 4 }], designGender: 'girl', ageChoice: null, theme: 'חד קרן וקשת בענן', colorPreference: '', wallDesignOption: 'paint' },
  ]
  await page.goto(`/checkout/x?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await page.getByLabel('טלפון נייד').fill('0501234567')
  // The profile name pre-fills the field; an empty last name is refused.
  await expect(page.getByLabel('שם פרטי')).toHaveValue('הורה')
  await page.getByLabel('שם משפחה').fill('')
  await page.getByRole('button', { name: /המשך לתשלום/ }).click()
  await expect(page.getByText('יש להזין שם משפחה')).toBeVisible()
  await page.getByLabel('שם פרטי').fill('הגר')
  await page.getByLabel('שם משפחה').fill('ברגיל')
  await page.getByRole('button', { name: /המשך לתשלום/ }).click()
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()

  const pay = page.getByRole('button', { name: /לתשלום ואישור ההזמנה/ })
  // QA V3: two short confirmations, no "ללא ליווי אישי".
  await expect(page.locator('[data-consent="design-model"]')).toHaveText('ידוע לי כי חבילת העיצוב מיועדת ליישום עצמאי, וכי הפריטים והחומרים נרכשים בנפרד.')
  await expect(page.locator('[data-consent="terms"]')).toHaveText('קראתי ואני מסכים/ה לתקנון ותנאי השימוש ולמדיניות הפרטיות.')
  await expect(page.getByText(/ללא ליווי אישי/)).toHaveCount(0)
  await expect(page.locator('[data-meet-ella="mini"]')).toBeVisible()
  await expect(pay).toBeDisabled()
  const boxes = page.getByRole('checkbox')
  const count = await boxes.count()
  await boxes.nth(count - 2).check()
  await expect(pay).toBeDisabled()
  await boxes.nth(count - 1).check()
  await expect(pay).toBeEnabled()
  await pay.click()
  await expect.poll(() => order).not.toBeNull()
  expect(order).toMatchObject({ acceptedTerms: true, fullName: 'הגר ברגיל' })
  // The exact wording the customer approved is sent with the order.
  const consents = (order as unknown as { acceptedConsents: string[] }).acceptedConsents
  expect(consents).toEqual([
    'ידוע לי כי חבילת העיצוב מיועדת ליישום עצמאי, וכי הפריטים והחומרים נרכשים בנפרד.',
    'קראתי ואני מסכים/ה לתקנון ותנאי השימוש ולמדיניות הפרטיות.',
  ])
  await expect(page.getByRole('heading', { name: 'עכשיו הקסם באמת מתחיל.' })).toBeVisible()
})

test('questionnaire: "המשך" is on the left and "חזרה" on the right', async ({ page }) => {
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  await page.goto('/questionnaire')
  const next = await page.getByRole('button', { name: /^המשך/ }).boundingBox()
  const back = await page.getByRole('button', { name: 'לדף הבית', exact: true }).boundingBox()
  expect(next && back && next.x < back.x).toBe(true)
})

test('package page: the theme concept, and the visualizer behind the Mix & Match button', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-warm-natural'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', roomId: '44444444-4444-4444-8444-444444444444', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  await page.goto(`/package/${packageId}`)
  await expect(page.getByRole('heading', { name: 'קונספט העיצוב' })).toBeVisible()
  await expect(page.getByText(/הם גדולים, מסקרנים ואיכשהו ילדים פשוט לא מפסיקים לאהוב אותם/)).toBeVisible()
  await page.getByRole('button', { name: 'להתאמה אישית ולהדמיה בחדר שלי' }).click()
  await expect(page).toHaveURL(/view=mix/)
  await expect(page.getByRole('heading', { name: 'העיצוב שלנו. הבחירה שלכם.' })).toBeVisible()
})

test('admin "חבילות ותוכן": theme mapping, color scales and packages in one place', async ({ page }) => {
  await signIn(page, { is_admin: true })
  let saved: Record<string, unknown> | null = null
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', async (route) => {
    if (route.request().method() === 'PUT') {
      saved = route.request().postDataJSON()
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({ json: { packageMapping: null, themeColorScales: {} } })
  })

  await page.goto('/admin?tab=packages')
  await expect(page.getByRole('heading', { name: 'חבילות, מוצרים וקישורים' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'מיפוי חבילות' })).toHaveCount(0)

  await page.getByRole('button', { name: /גיבורי על ג'וניור/ }).first().click()
  await expect(page.getByRole('heading', { name: "גיבורי על ג'וניור" })).toBeVisible()
  await expect(page.getByText('פרטי החבילה לפי גוון')).toBeVisible()
  await expect(page.getByRole('button', { name: /עריכת מוצרים וקישורים/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'מיפוי לסימניות' })).toBeVisible()

  await page.getByRole('button', { name: 'שינוי גוונים' }).click()
  await page.getByRole('button', { name: /סקלת ורודים/ }).click()
  // The bookmark notes are internal, so they start collapsed.
  await expect(page.getByText('לא מוצג באתר ולא משפיע על החבילות')).toBeVisible()
  await page.getByRole('button', { name: /מיפוי לסימניות/ }).click()
  await page.getByPlaceholder('מה עוד צריך לבדוק או לאשר').fill('לבדוק גוון נוסף')
  await page.getByRole('button', { name: 'שמירת שינויים' }).click()
  await expect(page.getByText('נשמר', { exact: true })).toBeVisible()
  expect(saved).toMatchObject({
    themeColorScales: { 'boy:3-5:junior-superheroes': ['warm-natural', 'calming-blues', 'happy-colorful', 'elegant-grays', 'soft-pinks'] },
    packageMapping: { themes: { 'boy:3-5:junior-superheroes': { note: 'לבדוק גוון נוסף', bookmarkName: "גיבורי על ג'וניור" } } },
  })

  await page.getByRole('button', { name: /פרטי החבילה/ }).first().click()
  await page.getByRole('button', { name: 'חזרה לנושא' }).click()
  await expect(page.getByRole('heading', { name: "גיבורי על ג'וניור" })).toBeVisible()
})

test('admin: a product added for an age shows up in every package of that age', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  let upsert: Record<string, unknown> | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', async (route) => {
    if (route.request().method() === 'POST') {
      upsert = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /מוצרים קבועים לפי גיל/ }).first().click()
  await expect(page.getByRole('heading', { name: 'מוצרים קבועים לפי גיל' })).toBeVisible()
  await page.getByRole('button', { name: 'קטגוריה חדשה' }).click()
  await page.getByPlaceholder('שם הקטגוריה, למשל: עיצוב הבסיס').fill('עיצוב הבסיס')
  await page.getByPlaceholder('שם המוצר, למשל: מנורת לילה').fill('מנורת לילה')
  await page.getByPlaceholder('https://… קישור לרכישה').fill('https://he.aliexpress.com/item/123.html')
  await page.getByRole('button', { name: 'שמירה לכל חבילות גילאי 0-2' }).click()
  await expect(page.getByText(/נשמר — המוצרים מופיעים עכשיו בכל חבילות הגיל/)).toBeVisible()
  expect(upsert).toMatchObject({
    id: 'age-shared:0-2',
    data: { ageGroup: '0-2', shoppingCategories: [{ category: 'עיצוב הבסיס', items: [{ name: 'מנורת לילה', link: 'https://he.aliexpress.com/item/123.html' }] }] },
  })
})

test('package page: the age-wide products appear in the shopping list', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-warm-natural'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', roomId: '55555555-5555-4555-8555-555555555555', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'age-shared:3-5',
          data: { shoppingCategories: [{ category: 'משלימים את הקסם', items: [{ name: 'מנורת דינוזאור קבועה', link: 'https://he.aliexpress.com/item/999.html', image: '' }] }] },
        },
        {
          id: 'age-shared:0-2',
          data: { shoppingCategories: [{ category: 'עיצוב הבסיס', items: [{ name: 'מוצר של קטנטנים', link: 'https://he.aliexpress.com/item/1.html', image: '' }] }] },
        },
      ],
    }),
  )
  await page.goto(`/package/${packageId}`)
  await expect(page.getByText('מנורת דינוזאור קבועה')).toBeVisible()
  await expect(page.getByText('מוצר של קטנטנים')).toHaveCount(0)
})

test('broken links: a link used by many packages is listed once', async ({ page }) => {
  await signIn(page, { is_admin: true })
  const row = (id: string, url: string, pkg: string, status = 'broken') => ({
    id, package_id: pkg, package_name: pkg, category: 'טקסטיל', item_name: 'פוסטרים', url, status,
    http_status: 404, problem: 'השרת החזיר שגיאה 404', first_failed_at: null, last_checked_at: null, handled_at: null,
  })
  const links = [
    row('1', 'https://he.aliexpress.com/item/1.html?spm=abc', 'ספארי · חמים'),
    row('2', 'https://he.aliexpress.com/item/1.html?spm=abc', 'ספארי · אפורים'),
    row('3', 'https://he.aliexpress.com/item/1.html?spm=abc', 'חלל · כחולים'),
    row('4', 'https://www.ikea.com/il/he/p/kallax/', 'חלל · כחולים', 'ok'),
  ]
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/links', (route) =>
    route.fulfill({ json: { links, counts: {}, lastRun: null, activeRun: null, scraping: { state: 'ok', remaining: 100, max: 1000 } } }),
  )
  let handledCall = ''
  await page.route('**/api/admin/links/*/handled', (route) => {
    handledCall = route.request().url()
    return route.fulfill({ json: { ok: true } })
  })

  await page.goto('/admin?tab=links')
  await expect(page.getByText('קישורים שונים')).toBeVisible()
  await expect(page.getByText('בשימוש ב-4 מקומות בחבילות')).toBeVisible()
  // One row for the broken link, not three.
  await expect(page.getByRole('button', { name: 'בשימוש ב-3 חבילות' })).toHaveCount(1)
  await expect(page.getByText('he.aliexpress.com/item/1.html', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'בשימוש ב-3 חבילות' }).click()
  await expect(page.getByText('ספארי · אפורים')).toBeVisible()
  await page.getByRole('button', { name: 'סימון כטופל' }).click()
  await expect.poll(() => handledCall).toContain('/api/admin/links/')

  // The admin can confirm a link by hand.
  let verifyCall = ''
  await page.route('**/api/admin/links/*/verify', (route) => {
    verifyCall = route.request().url()
    return route.fulfill({ json: { ok: true } })
  })
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'בדקתי בעצמי — תקין' }).click()
  await expect.poll(() => verifyCall).toContain('/api/admin/links/1/verify')
})

test('admin: a new color scale is created and offered in chosen themes from one screen', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let settingsPut: { themeColorScales?: Record<string, string[]> } | null = null
  await page.route('**/api/admin/settings', (route) => {
    if (route.request().method() === 'PUT') {
      settingsPut = route.request().postDataJSON()
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({ json: { packageMapping: null, themeColorScales: {} } })
  })
  let scaleUpsert: { id?: string; data?: { name: string; colors: { hex: string; name: string; code?: string }[] } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_color_scales**', (route) => {
    if (route.request().method() === 'POST') {
      scaleUpsert = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto('/admin?tab=colors')
  await expect(page.getByText('איך מוסיפים סקלת צבעים?')).toBeVisible()
  // Existing scales show where they are used.
  await expect(page.getByRole('button', { name: /חמים טבעיים/ })).toContainText('מוצעת ב-36 נושאים')

  await page.getByRole('button', { name: 'סקלת צבעים חדשה' }).click()
  await page.getByPlaceholder('למשל: סגולים רכים').fill('סגולים רכים')
  await page.getByRole('button', { name: 'הדבקת רשימת גוונים' }).click()
  await page.locator('textarea').fill('לבנדר בהיר #E6DDF0 7021\nסגול מאובק #B9A7CC\nשזיף #6E4F7A')
  await page.getByRole('button', { name: 'החלפת הגוונים ברשימה הזו' }).click()
  await expect(page.getByLabel('קוד צבע')).toHaveCount(3)

  // Offer it in every girls 0-2 theme with one click.
  const girls02 = page.locator('div.rounded-sm', { hasText: 'גילאי 0-2' }).filter({ hasText: 'פרחים' }).last()
  await girls02.getByRole('button', { name: 'הכל' }).click()
  await expect(page.getByText('נבחרו 4 מתוך 36 נושאים')).toBeVisible()

  await page.getByRole('button', { name: 'שמירת הסקלה' }).click()
  await expect(page.getByText(/נשמר ✓ — הסקלה מוצעת ב-4 נושאים/)).toBeVisible()

  expect(scaleUpsert!.data!.name).toBe('סגולים רכים')
  expect(scaleUpsert!.data!.colors.map((c) => c.hex)).toEqual(['#E6DDF0', '#B9A7CC', '#6E4F7A'])
  expect(scaleUpsert!.data!.colors[0]).toMatchObject({ name: 'לבנדר בהיר', code: '7021' })
  const newId = scaleUpsert!.id!
  expect(newId).toMatch(/^scale-/)
  const saved = settingsPut!.themeColorScales!
  const keys = Object.keys(saved).filter((key) => saved[key].includes(newId))
  expect(keys).toHaveLength(4)
  expect(keys.every((key) => key.startsWith('girl:0-2:'))).toBe(true)
  // The theme keeps its existing colors; the new one is added at the end.
  expect(saved['girl:0-2:moon-stars-sky']).toEqual(['warm-natural', 'calming-blues', 'happy-colorful', 'elegant-grays', newId])
})




test('admin: a new theme is added and appears in the theme list', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let settingsPut: { themeColorScales?: Record<string, string[]> } | null = null
  await page.route('**/api/admin/settings', (route) => {
    if (route.request().method() === 'PUT') {
      settingsPut = route.request().postDataJSON()
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({ json: { packageMapping: null, themeColorScales: {} } })
  })
  let themesRow: { id: string; data: { themes: { id: string; name: string; gender: string; ageId: string; concept: string }[] } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      themesRow = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: themesRow ? [themesRow] : [] })
  })

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: 'נושא חדש' }).click()
  await page.getByRole('button', { name: 'בנות', exact: true }).last().click()
  await page.getByRole('button', { name: 'גילאי 3-5', exact: true }).click()
  // A name already used in that age is refused.
  await page.getByPlaceholder('למשל: חיות הג׳ונגל').fill('חד קרן וקשת בענן')
  await expect(page.getByText(/כבר יש נושא בשם/)).toBeVisible()
  await page.getByPlaceholder('למשל: חיות הג׳ונגל').fill('חיות הג׳ונגל')
  await page.getByPlaceholder(/כמה משפטים על האווירה/).fill('חדר ירוק ועשיר בצמחייה')
  await page.getByRole('button', { name: 'הוספת הנושא לאתר' }).click()

  await expect(page.getByRole('heading', { name: 'חיות הג׳ונגל' })).toBeVisible()
  await expect(page.getByText('נוסף ידנית')).toBeVisible()
  expect(themesRow!.id).toBe('catalog:custom-themes')
  const theme = themesRow!.data.themes[0]
  expect(theme).toMatchObject({ name: 'חיות הג׳ונגל', gender: 'girl', ageId: '3-5', concept: 'חדר ירוק ועשיר בצמחייה' })
  expect(theme.id).not.toMatch(/-(boy|girl|unisex)-/)
  expect(settingsPut!.themeColorScales![`girl:3-5:${theme.id}`]).toEqual(['warm-natural', 'calming-blues', 'happy-colorful', 'elegant-grays'])
  // Four packages, one per color (images); products are one list for the theme.
  await expect(page.getByText('פרטי החבילה', { exact: true })).toHaveCount(4)
  await expect(page.getByText('אין מוצרים עדיין').first()).toBeVisible()
})

test('a theme added in the admin is offered on the site', async ({ page }) => {
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [{ id: 'catalog:custom-themes', data: { themes: [{ id: 'customjungle', name: 'חיות הג׳ונגל', gender: 'boy', ageId: '3-5', concept: 'קונספט הג׳ונגל' }] } }],
    }),
  )
  await page.route('**/api/checkout/quote', (route) => route.fulfill({ json: { total: 540 } }))
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  const rooms = [
    { children: [{ name: 'ארד', gender: 'boy', age: 4 }], designGender: 'boy', ageChoice: null, theme: 'חיות הג׳ונגל', colorPreference: 'חמים טבעיים', wallDesignOption: 'paint' },
  ]
  await page.goto(`/preview/recommended?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await expect(page.getByText('חבילת חיות הג׳ונגל לגיל 4')).toBeVisible()
})

test('theme products: one main list, versions inherit it and keep only their adjustments', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  let saved: { id: string; data: { products: { master: Record<string, { name: string }[]>; layers: Record<string, { removed: string[]; added: { item: { name: string } }[] }> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      saved = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^ספארי/ }).first().click()
  await page.getByRole('button', { name: /עריכת מוצרים וקישורים/ }).click()
  await expect(page.getByRole('heading', { name: 'מוצרים וקישורים — ספארי' })).toBeVisible()
  // The existing per-color products became the main list, in the three sections.
  for (const label of ['מוצרי בסיס', 'משלימים את הקסם', 'ריהוט משלים לבחירה']) {
    await expect(page.getByRole('heading', { name: new RegExp(`^${label}`) })).toBeVisible()
  }

  // Add a product to the main list once.
  const base = page.locator('section.rounded-sm', { has: page.getByRole('heading', { name: /^מוצרי בסיס/ }) })
  await base.getByRole('button', { name: 'הוספת מוצר' }).click()
  await base.getByPlaceholder('שם המוצר').last().fill('מנורת ג׳ונגל')
  await base.getByPlaceholder('קישור קנייה https://…').last().fill('https://shop.example/lamp')

  const versionTab = (scale: string, wall: string) =>
    page.locator('div.flex.flex-wrap.items-center', { hasText: scale }).getByRole('button', { name: new RegExp(`^${wall}`) })
  const row = (name: string) => page.locator(`[data-product-row="${name}"]`)
  const form = page.locator('[data-action-form]')

  // Every version inherits it.
  await versionTab('חמים טבעיים', 'חיפוי קיר דקורטיבי').click()
  await expect(row('מנורת ג׳ונגל')).toContainText('מהרשימה הראשית')
  // The paint version shows the scale's wall paint first; the covering one asks for a covering item.
  await expect(page.getByText('עדיין לא הוגדר פריט חיפוי לגרסה הזו')).toBeVisible()

  // Remove it from this version only.
  await row('מנורת ג׳ונגל').getByRole('button', { name: 'הסרה' }).click()
  await form.getByRole('button', { name: 'הסרה', exact: true }).click()
  await expect(row('מנורת ג׳ונגל')).toContainText('הוסר בגרסה זו')
  await versionTab('חמים טבעיים', 'קיר בצביעה').click()
  await expect(row('מנורת ג׳ונגל')).toContainText('מהרשימה הראשית')

  // Add a decoration to every covering version in one action.
  await versionTab('חמים טבעיים', 'חיפוי קיר דקורטיבי').click()
  const magic = page.locator('section.rounded-sm', { has: page.getByRole('heading', { name: /^משלימים את הקסם/ }) })
  await magic.getByRole('button', { name: 'הוספת מוצר' }).click()
  await magic.getByPlaceholder('שם המוצר').fill('קישוט מעל החיפוי')
  await form.locator('select').selectOption('wall:covering')
  await form.getByRole('button', { name: 'הוספה', exact: true }).click()
  await expect(row('קישוט מעל החיפוי')).toContainText('נוסף בכל גרסאות החיפוי')
  const otherScale = await page.locator('div.flex.flex-wrap.items-center span.w-28').nth(1).innerText()
  await versionTab(otherScale, 'חיפוי קיר דקורטיבי').click()
  await expect(row('קישוט מעל החיפוי')).toBeVisible()
  await versionTab(otherScale, 'קיר בצביעה').click()
  await expect(page.getByText('קישוט מעל החיפוי')).toHaveCount(0)

  // Restore the removed product.
  await versionTab('חמים טבעיים', 'חיפוי קיר דקורטיבי').click()
  await row('מנורת ג׳ונגל').getByRole('button', { name: 'שחזור' }).click()
  await expect(row('מנורת ג׳ונגל')).toContainText('מהרשימה הראשית')

  await page.getByRole('button', { name: 'שמירה ופרסום לאתר' }).click()
  await expect(page.getByText(/נשמר — כל הגרסאות/)).toBeVisible()
  expect(saved!.id).toBe('theme-products:boy:0-2:safari')
  const products = saved!.data.products
  expect(products.master.base.some((i) => i.name === 'מנורת ג׳ונגל')).toBe(true)
  expect(products.layers['wall:covering'].added.map((a) => a.item.name)).toEqual(['קישוט מעל החיפוי'])
  // The restore left no adjustment behind for that version.
  expect(products.layers['variant:warm-natural:covering']).toBeUndefined()
})

test('package page: products in three sections, for the wall the family chose', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-calming-blues'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'covering', roomId: '55555555-5555-4555-8555-555555555555', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  const item = (id: string, name: string) => ({ id, name, link: `https://shop.example/${id}`, image: '' })
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'theme-products:boy:3-5:dinosaurs',
          data: {
            products: {
              version: 1,
              master: { base: [item('rug', 'שטיח דינוזאורים'), item('stickers', 'מדבקות קיר')], magic: [item('frames', 'מסגרות')], furniture: [item('kallax', 'כוורת')] },
              layers: { 'wall:covering': { replaced: {}, removed: ['stickers'], added: [] } },
              wallItems: { 'calming-blues:covering': item('wall', 'חיפוי קיר כחול') },
            },
          },
        },
      ],
    }),
  )
  await page.goto(`/package/${packageId}`)
  await page.getByText('לרשימת הקניות המלאה').click()
  // Shopping V5: a depth screen with the three professional groups, in order.
  await expect(page).toHaveURL(/view=shopping/)
  await expect(page.getByRole('heading', { name: 'רשימת הקניות שלי' })).toBeVisible()
  const headings = await page.locator('.sd-banner h2').allInnerTexts()
  expect(headings.map((h) => h.trim())).toEqual(['עיקרי העיצוב', 'משלימים את הקסם', 'ריהוט משלים לבחירה'])
  const baseItems = page.locator('[data-group="essentials"] [data-shop-row]')
  await expect(baseItems.first()).toContainText('חיפוי קיר כחול')
  await expect(baseItems.getByText('שטיח דינוזאורים')).toBeVisible()
  await expect(page.getByText('מדבקות קיר')).toHaveCount(0)
})

test('Mix & Match + Your Room V9.3: choices saved at once and everywhere, one form, photo, visualization, kept only on approval', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-calming-blues'
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'paint', roomId: '66666666-6666-4666-8666-666666666666', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.route('https://img.example/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: png }))
  const item = (id: string, name: string, alternatives: { id: string; name: string }[] = []) => ({
    id, name, link: `https://shop.example/${id}`, image: `https://img.example/${id}.png`,
    alternatives: alternatives.map((a) => ({ name: a.name, link: `https://shop.example/${a.id}`, image: `https://img.example/${a.id}.png` })),
  })
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'theme-products:boy:3-5:dinosaurs',
          data: { products: { version: 1, master: { base: [
            item('art', 'סט תמונות דינוזאורים', [{ id: 'art2', name: 'איורים מינימליסטיים' }, { id: 'art3', name: 'איורים בוטניים' }]),
            item('rug', 'שטיח יוטה עגול', [{ id: 'rug2', name: 'שטיח כותנה שמנת' }, { id: 'rug3', name: 'שטיח פסים' }]),
            item('lamp', 'אהיל ראטן טבעי', [{ id: 'lamp2', name: 'אהיל פשתן' }, { id: 'lamp3', name: 'אהיל קלוע' }]),
            item('shelf', 'מדף'),
          ], magic: [], furniture: [] }, layers: {}, wallItems: {} } },
        },
        {
          id: 'theme-media:boy:3-5:dinosaurs',
          data: { media: { teasers: {}, renders: {}, roomDetails: { 'calming-blues:paint': {
            wallName: 'בז׳ טבעי', wallCode: 'T-1', wallHex: '#d8cbb6', wallLayout: 'PD-W05',
            wallShadeOptions: [{ name: 'ירוק מרווה', code: 'T-2', hex: '#a9ab94' }, { name: 'אבן', hex: '#cfc8bd' }, { name: 'חול בהיר', hex: '#e9e1cf' }],
          } } } },
        },
      ],
    }),
  )
  // The server's room, in memory (its rules are tested in design-back).
  let room: Record<string, any> = { revision: 0, choices: {}, profile: { scenario: 'existing', beds: [{ mode: 'keep', type: 'recommend' }], wardrobe: 'keep', layout: 'keep', length: null, width: null, skip: false }, photo: null, job: null, result: null, approved: null }
  const missing = () => (!room.photo ? 'בחרו תמונה או חדר לדוגמה כדי להמשיך.' : room.photo.source === 'sample' || room.profile.skip || (room.profile.length && room.profile.width) ? '' : 'הזינו מידות או סמנו שתמלאו אותן בהמשך.')
  const same = (p: Record<string, any> | null) => p && { ...p, current: JSON.stringify(p.choices) === JSON.stringify(room.choices), sameRoom: true }
  const view = () => ({ ...room, missing: missing(), result: same(room.result), approved: same(room.approved) })
  const renders: Record<string, unknown>[] = []
  let conflict = false
  let fail = true
  await page.route('**/api/rooms/design**', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: view() })
    const body = request.postDataJSON()
    const path = new URL(request.url()).pathname.split('/design')[1]
    if (path === '/approve') { room.approved = room.result; return route.fulfill({ json: view() }) }
    if (conflict || body.revision !== room.revision) {
      if (conflict) { conflict = false; room = { ...room, revision: room.revision + 1, choices: { ...room.choices, lamp: 2 } } }
      return route.fulfill({ status: 409, json: { error: 'הבחירות עודכנו בינתיים במכשיר אחר.', details: { conflict: true, state: view() } } })
    }
    if (path === '/render') {
      renders.push(body)
      await new Promise((r) => setTimeout(r, 400))
      if (fail) { fail = false; return route.fulfill({ status: 502, json: { error: 'לא הצלחנו ליצור את ההדמיה. התמונה והבחירות שלכם נשמרו, אפשר לנסות שוב.' } }) }
      room.result = { id: `r${renders.length}`, url: 'https://img.example/result.png', choices: room.choices, sample: '', at: '2026-12-29' }
      return route.fulfill({ json: view() })
    }
    if (path === '/photo') room.photo = body.sample ? { source: 'sample', sample: body.sample, url: '', width: 0, height: 0 } : body.image ? { source: 'personal', sample: '', url: 'https://img.example/photo.png', width: 800, height: 1000 } : null
    else room = { ...room, ...(body.choices ? { choices: body.choices } : {}), ...(body.profile ? { profile: body.profile } : {}) }
    room.revision += 1
    return route.fulfill({ json: view() })
  })
  const written: string[] = []
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => {
    if (route.request().method() !== 'GET') { written.push(route.request().postDataJSON().kind); return route.fulfill({ status: 201, json: [] }) }
    const url = route.request().url()
    const payload = url.includes('kind=eq.mix') ? { [packageId]: { saved: room.choices, approved: room.approved } } : url.includes('kind=eq.basket') ? { [JSON.stringify(['מוצרי בסיס', 'אהיל פשתן', 3])]: { status: 'bought' } } : null
    return route.fulfill({ json: payload ? { payload } : null })
  })
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

  await page.goto(`/package/${packageId}`)
  // The approved order of the page.
  const order = await page.evaluate(() => ['.concept', '#mix', '[data-closeups]', '[data-story-entry]', '#shopping-area', '[data-budget]', '#implementation', '#my-notes'].map((q) => document.querySelector(q)?.getBoundingClientRect().top ?? -1))
  expect(order).toEqual([...order].sort((a, b) => a - b))
  await expect(page.locator('[data-mix-strip] figure')).toHaveCount(4)
  await page.locator('[data-open-mix]').click()
  const screen = page.locator('[data-mix-screen]')
  await expect(screen.getByRole('heading', { name: 'העיצוב שלנו. הבחירה שלכם.' })).toBeVisible()
  for (const [key, count] of [['art', 3], ['rug', 3], ['lamp', 3], ['shade', 4]] as const) {
    await expect(screen.locator(`[data-mix-cat="${key}"] .yr-option`)).toHaveCount(count)
    await expect(screen.locator(`[data-mix-cat="${key}"] .yr-option`).first()).toHaveAttribute('aria-pressed', 'true')
  }
  // The site's header keeps its own look on this screen.
  expect(await page.locator('header button').first().evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe('0px')
  // Every pick is saved by itself and shows in the combination.
  await screen.locator('.yr-option', { hasText: 'שטיח פסים' }).click()
  await screen.locator('.yr-option', { hasText: 'ירוק מרווה' }).click()
  await expect(screen.locator('[data-tile="rug"]')).toContainText('שטיח פסים')
  await expect(screen.getByText('גוון קיר עודכן: ירוק מרווה')).toBeVisible()
  await expect.poll(() => room.choices).toEqual({ rug: 2, shade: 1 })
  for (const width of [320, 430, 390]) { await page.setViewportSize({ width, height: 844 }); await noSideScroll() }

  // Another device changed the lamp: its choice is shown, ours is not forced over it.
  conflict = true
  await screen.locator('.yr-option', { hasText: 'איורים בוטניים' }).click()
  await expect(screen.locator('[data-save-error]')).toContainText('במכשיר אחר')
  await expect(screen.locator('[data-tile="lamp"]')).toContainText('אהיל קלוע')
  await expect(screen.locator('[data-tile="art"]')).toContainText('סט תמונות דינוזאורים')
  // An item already marked as bought is swapped only after asking.
  await screen.locator('.yr-option', { hasText: 'אהיל פשתן' }).click()
  await expect.poll(() => room.choices.lamp).toBe(1)
  await screen.locator('.yr-option', { hasText: 'אהיל ראטן טבעי' }).click()
  await expect(screen.locator('[data-mix-confirm]')).toContainText('אהיל פשתן')
  await screen.getByRole('button', { name: 'להשאיר כמו שהוא' }).click()
  expect(room.choices.lamp).toBe(1)

  // One preparation form: furniture questions only when something changes.
  await screen.locator('[data-mix-next]').click()
  await expect(page).toHaveURL(/step=room/)
  await expect(screen.locator('[data-room-furniture]')).toHaveCount(0)
  await screen.getByLabel('חדר חדש, התחלה חדשה').check()
  await expect(screen.locator('[data-bed="0"]')).toContainText('יהלי')
  await expect(screen.getByText('נשאיר את המיטה הקיימת')).toHaveCount(0)
  await expect(screen.locator('[data-room-layout]')).toHaveCount(0)
  await screen.getByLabel('החדר שלנו, עם כמה שינויים').check()
  await screen.getByLabel('נשמח לראות הצעה למיטה מתאימה, להשראה').check()
  await screen.getByLabel('סוג מיטה עבור יהלי').selectOption('teen')
  await expect(screen.locator('[data-room-layout]')).toBeVisible()
  const create = screen.locator('[data-room-create]')
  await expect(create).toBeDisabled()
  await screen.locator('[data-room-sample]').click()
  await expect(screen.getByLabel('חדר הדוגמה')).toHaveValue('teen')
  await expect(create).toBeEnabled()
  await screen.locator('[data-room-gallery]').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: png })
  await expect(screen.getByText('✓ התמונה התקבלה')).toBeVisible()
  await expect(screen.getByText(/צילום לרוחב או מהפינה/)).toBeVisible()
  await expect(create).toBeDisabled()
  await screen.getByPlaceholder('למשל 350').fill('3.5')
  await screen.getByPlaceholder('למשל 300').fill('300')
  await expect(screen.getByText(/3.5 מטר הם 350/)).toBeVisible()
  await expect(create).toBeDisabled()
  await screen.getByPlaceholder('למשל 350').fill('350')
  await expect(create).toBeEnabled()
  for (const width of [320, 430, 390]) { await page.setViewportSize({ width, height: 844 }); await noSideScroll() }

  // A failure keeps everything; the next try works; nothing is kept in the story by itself.
  await create.click()
  await expect(screen.locator('[data-render-pending]')).toBeVisible()
  await expect(screen.locator('[data-render-error]')).toContainText('נשמרו')
  await screen.locator('[data-render-error] button').click()
  await expect(screen.locator('[data-result]')).toBeVisible()
  expect(renders).toHaveLength(2)
  expect(room.approved).toBeNull()
  await expect(screen.locator('[data-result-export]')).toHaveCount(0)
  await screen.locator('[data-result-approve]').click()
  await expect(screen.locator('[data-result-kept]')).toBeVisible()
  await expect(screen.locator('[data-export-download]')).toBeEnabled()
  const file = page.waitForEvent('download')
  await screen.locator('[data-export-download]').click()
  expect((await file).suggestedFilename()).toMatch(/^Petite-Dreams-.*\.jpg$/)
  await noSideScroll()

  // A different choice makes the picture out of date; the next step goes straight to an updated one.
  await screen.getByRole('button', { name: 'שינוי פריטים ב־Mix & Match' }).click()
  await screen.locator('.yr-option', { hasText: 'שטיח כותנה שמנת' }).click()
  await expect.poll(() => room.choices.rug).toBe(1)
  await page.goBack()
  await expect(screen.locator('[data-result-stale]')).toBeVisible()
  await page.goForward()
  await screen.locator('[data-mix-next]').click()
  await expect.poll(() => renders.length).toBe(3)
  await expect(screen.locator('[data-result-approve]')).toBeVisible()
  expect(room.approved.id).toBe('r2')

  // The shopping list has the chosen products and the chosen shade, never the originals next to them.
  await page.goto(`/package/${packageId}?view=shopping`)
  await expect(page.getByText('שטיח כותנה שמנת').first()).toBeVisible()
  await expect(page.getByText('שטיח יוטה עגול')).toHaveCount(0)
  await expect(page.getByText('צבע לקיר המרכזי: ירוק מרווה').first()).toBeVisible()
  await expect(page.getByText('צבע לקיר המרכזי: כותנה טבעית')).toHaveCount(0)

  // The story: the real choices, and the approved visualization apart from the real photos.
  await page.goto(`/package/${packageId}?view=story`)
  const chosen = page.locator('[data-story-choices]')
  await expect(chosen).toContainText('ירוק מרווה')
  await expect(chosen).toContainText('קוד T-2')
  const kept = page.locator('[data-story-visualization]')
  await expect(kept).toContainText('אינה תמונת החדר לאחר הביצוע')
  await kept.getByRole('button').click()
  await expect(page).toHaveURL(/view=mix&step=saved/)
  await expect(page.locator('[data-result="r2"]')).toBeVisible()
  // The page never writes the choices behind the server's back.
  expect(written).not.toContain('mix')
})

test('packages manager: agent answers, proposes a change that runs only after approval; flowchart and route check', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  await page.route('**/api/admin/packages/overview', (route) =>
    route.fulfill({
      json: {
        purchases: [{ date: '2026-12-01', customer: 'משפחת כהן', packageId: 'animals-boy-warm-natural', theme: 'ספארי', age: '0-2', gender: 'boy', color: 'חמים', wall: 'paint', children: 'נועם 1', archived: false }],
        linkProblems: [{ packageId: 'animals-boy-warm-natural', item: 'פוסטרים', url: 'https://he.aliexpress.com/item/1005009279459752.html?spm=a2g0o.productlist.main.3.5e70n3xcn3xcP0&algo_pvid=83b86da8-247e-4b5d-a1ee-d25b6068dedb&algo_exp_id=83b86da8-247e-4b5d-a1ee-d25b6068dedb-2&pdp_ext_f=%7B%22order%22%3A%22352%22%2C%22spu_best_type%22%3A%22price%22%2C%22eval%22%3A%221%22%2C%22fromPage%22%3A%22search%22%7D&pdp_npi=6%40dis%21ILS%2112.91%2112.91%21%21%214.37%214.37%21%402140f53817797089885475537eb278%2112000048591918557%21sea%21IL%210%21ABX%211%210%21n_tag%3A-29910%3Bd%3Acbfd9ef7%3Bm03_new_user%3A-29895&curPageLogUid=nzur8pa5CNDO&utparam-url=scene%3Asearch%7Cquery_from%3A%7Cx_object_id%3A1005009279459752%7C_p_origin_prod%3A', status: 'broken', problem: 'המוצר לא זמין', handled: false }],
      },
    }),
  )
  const saved: { id: string; data: { products: { master: Record<string, { id: string; name: string; link: string }[]> } } }[] = []
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      for (const row of Array.isArray(body) ? body : [body]) if (String(row?.id).startsWith('theme-products:')) saved.push(row)
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })
  let sentCatalog = ''
  let productId = ''
  await page.route('**/api/admin/packages/agent', async (route) => {
    const body = route.request().postDataJSON()
    sentCatalog = body.catalog
    const safari = sentCatalog.slice(sentCatalog.indexOf('## boy:0-2:safari'))
    productId = /#(\S+) מסגרות/.exec(safari)?.[1] ?? ''
    await route.fulfill({
      json: {
        answer: 'בנושא **ספארי** יש קישור שבור אחד.\n- פוסטרים: המוצר לא זמין',
        actions: [
          { type: 'update_product', theme: 'boy:0-2:safari', productId, changes: { link: 'https://shop.example/new-frames' }, label: 'החלפת הקישור של המסגרות בספארי' },
          { type: 'open_preview', packageId: 'animals-boy-warm-natural', wall: 'paint', label: 'פתיחת החבילה' },
        ],
      },
    })
  })

  await page.goto('/admin?tab=manage')
  const manager = page.locator('[data-packages-manager]')
  await expect(manager.getByRole('heading', { name: 'ניהול חבילות' })).toBeVisible()
  await expect(manager.locator('[data-packages-stats]')).toContainText('רכישות פעילות')

  // The agent gets the whole structure, answers, and proposes a change.
  await manager.getByRole('button', { name: 'אילו קישורים שבורים יש בחבילות שכבר נקנו?' }).click()
  await expect(manager.locator('[data-agent-answer]')).toContainText('יש קישור שבור אחד')
  expect(sentCatalog).toContain('## boy:0-2:safari')
  expect(sentCatalog).toContain('bought by: משפחת כהן')
  expect(sentCatalog).toContain('broken links: https://he.aliexpress.com/item/1005009279459752.html?spm=a2g')
  expect(productId).not.toBe('')
  // Nothing is saved before approval.
  expect(saved).toHaveLength(0)
  await manager.locator('[data-agent-action="update_product"]').getByRole('button', { name: 'אישור' }).click()
  await expect(manager.locator('[data-agent-action="update_product"]')).toContainText('עודכן')
  expect(saved).toHaveLength(1)
  expect(saved[0].id).toBe('theme-products:boy:0-2:safari')
  const items = Object.values(saved[0].data.products.master).flat()
  expect(items.find((i) => i.id === productId)?.link).toBe('https://shop.example/new-frames')

  // Flowchart: genders → ages → themes → color scale × wall cells.
  const flow = manager.locator('[data-packages-flow]')
  await expect(flow.locator('[data-flow-gender="boy"]')).toBeVisible()
  await flow.locator('[data-flow-theme="boy:0-2:safari"] > button').click()
  await expect(flow.locator('[data-flow-theme="boy:0-2:safari"] [data-cell]')).toHaveCount(8)
  await flow.locator('[data-cell="boy:0-2:safari|warm-natural|paint"]').click()
  const panel = manager.locator('[data-version-panel]')
  await expect(panel).toContainText('ספארי')
  await expect(panel).toContainText('משפחת כהן')

  // Route check: which package does a family get.
  const routeCheck = manager.locator('[data-route-check]')
  await routeCheck.getByLabel('מגדר העיצוב').selectOption('boy')
  await routeCheck.getByLabel('גיל').selectOption('1')
  await routeCheck.getByLabel('נושא').selectOption('ספארי')
  await expect(routeCheck.locator('[data-route-result]')).toContainText('animals-boy-warm-natural')
})

test('admin preview: the package page opens for the admin (no bounce to the admin panel) with the visualizer', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.goto('/package/dinosaurs-boy-3-5-warm-natural?preview=1&wall=paint')
  await expect(page.getByText(/תצוגה מקדימה למנהלת/)).toBeVisible()
  await page.getByRole('button', { name: 'להתאמה אישית ולהדמיה בחדר שלי' }).click()
  await expect(page.getByRole('heading', { name: 'העיצוב שלנו. הבחירה שלכם.' })).toBeVisible()
  await page.getByRole('button', { name: 'חזרה לחבילת העיצוב' }).click()
  // Midrag: the professionals the room needs, derived from the package itself (painted wall → painter).
  await expect(page.locator('[data-midrag] [data-work-types]')).toContainText('צבעי')
  expect(new URL(page.url()).pathname).toBe('/package/dinosaurs-boy-3-5-warm-natural')
  // Without ?preview=1 the admin still goes to the admin panel.
  await page.goto('/package/dinosaurs-boy-3-5-warm-natural')
  await expect(page).toHaveURL(/\/admin/)
})

test('admin: a built-in theme is renamed everywhere; the old name still matches', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  const upserts: { id: string; data: { names?: Record<string, { name: string; aliases: string[] }> } }[] = []
  let namesRow: unknown = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      for (const row of Array.isArray(body) ? body : [body]) {
        upserts.push(row)
        if (row.id === 'catalog:theme-names') namesRow = row
      }
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: namesRow ? [namesRow] : [] })
  })

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^ספארי/ }).first().click()
  await page.getByRole('button', { name: 'שינוי שם הקולקציה' }).click()
  await page.locator('input[value="ספארי"]').fill('ספארי בטבע')
  await page.locator('[data-rename-en]').fill('Into the Wild')
  await page.getByRole('button', { name: 'שמירת השם' }).click()
  await expect(page.getByRole('heading', { name: 'ספארי בטבע' })).toBeVisible()
  const names = upserts.find((row) => row.id === 'catalog:theme-names')!.data.names!
  expect(names['boy:0-2:safari']).toEqual({ name: 'ספארי בטבע', en: 'Into the Wild', aliases: ['ספארי'] })
  await expect(page.getByRole('button', { name: /^ספארי בטבע/ }).first()).toBeVisible()
})

test('a renamed theme: old purchases show the new name and still open their package', async ({ page }) => {
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({ json: [{ id: 'catalog:theme-names', data: { names: { 'boy:3-5:dinosaurs': { name: 'ארץ הדינוזאורים', en: 'Dino Kingdom', aliases: ['עולם הדינוזאורים'] } } } }] }),
  )
  await page.route('**/api/checkout/quote', (route) => route.fulfill({ json: { total: 540 } }))
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  // A questionnaire answer saved with the old name still finds the theme.
  const rooms = [
    { children: [{ name: 'ארד', gender: 'boy', age: 4 }], designGender: 'boy', ageChoice: null, theme: 'דינוזאורים', colorPreference: 'חמים טבעיים', wallDesignOption: 'paint' },
  ]
  await page.goto(`/preview/recommended?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await expect(page.getByText('חבילת ארץ הדינוזאורים לגיל 4')).toBeVisible()
  await expect(page.getByText('Dino Kingdom').first()).toBeVisible()
})

test('a collection from the builder: names, cover, teaser and six colours come from one source and follow a rename', async ({ page }) => {
  const palette = ['#F1ECE4', '#D9C7AE', '#B79C7C', '#8A6F52', '#A9B0A2', '#5E6B5A']
  const teaser = '/studio-icon-512.png'
  const theme = { id: 'studio1', gender: 'boy', ageId: '3-5', name: 'שביל הכוכבים', nameEn: 'Stardust Trail', concept: 'חדר לילה רך', hidden: false }
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        { id: 'catalog:custom-themes', data: { themes: [theme] } },
        {
          id: 'theme-media:boy:3-5:studio1',
          data: {
            media: {
              teasers: { 'warm-natural': teaser },
              renders: { 'warm-natural:paint': { hero: '/studio-icon-192.png', gallery: [] } },
              roomDetails: { 'warm-natural:paint': { palette } },
              builder: { at: '2026-12-28', board: 'x', plainTeasers: [teaser], teasers: {}, renders: {}, roomDetails: {} },
            },
          },
        },
      ],
    }),
  )
  await page.route('**/api/checkout/quote', (route) => route.fulfill({ json: { total: 540 } }))
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  const rooms = [{ children: [{ name: 'ארד', gender: 'boy', age: 4 }], designGender: 'boy', ageChoice: null, theme: 'שביל הכוכבים', colorPreference: 'חמים טבעיים', wallDesignOption: 'paint' }]
  const url = `/preview/recommended?rooms=${encodeURIComponent(JSON.stringify(rooms))}`
  await page.goto(url)
  const match = page.locator('[data-room-preview="0"]')
  await expect(match.locator('[data-name-plate] img')).toHaveAttribute('src', new RegExp('studio-icon-512'))
  await expect(match.locator('[data-name-plate] .cover-card')).toContainText('Stardust Trail')
  await expect(match.locator('[data-name-plate] .cover-card')).toContainText('שביל הכוכבים')
  await expect(match.locator('.preview-collection')).toHaveText('Stardust Trail')
  const shown = await match.locator('.swatches i, .swatches span').evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor))
  expect(shown).toEqual(palette.map((hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`))
  // One change of the name in the admin row: the cover and the headings follow, with the same picture.
  theme.nameEn = 'Night Riders'
  await page.goto(url)
  await expect(match.locator('[data-name-plate] .cover-card')).toContainText('Night Riders')
  await expect(match.locator('.preview-collection')).toHaveText('Night Riders')
})

test('visualizations: bulk upload assigns files by name and saves them per color scale and wall type', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => route.fulfill({ json: { Key: 'package-images/x.png' } }))
  let saved: { id: string; data: { media: { teasers: Record<string, string>; renders: Record<string, { hero: string }> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      saved = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).first().click()
  // The readiness table shows what is missing for each color scale.
  await expect(page.getByRole('heading', { name: /מוכנות לפרסום/ })).toBeVisible()
  await page.getByRole('button', { name: /ניהול הדמיות וטיזרים/ }).click()
  await expect(page.getByRole('heading', { name: 'הדמיות וטיזרים — עולם הדינוזאורים' })).toBeVisible()

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.locator('input[type="file"][multiple]').first().setInputFiles([
    { name: 'dinosaurs-fresh-greens-covering.png', mimeType: 'image/png', buffer: png },
    { name: 'teaser-warm-natural.png', mimeType: 'image/png', buffer: png },
    { name: 'IMG_2041.png', mimeType: 'image/png', buffer: png },
  ])
  await expect(page.getByText(/לפי שם הקובץ: .+ · חיפוי קיר דקורטיבי/)).toBeVisible()
  await expect(page.getByText(/לפי שם הקובץ: טיזר · חמים טבעיים/)).toBeVisible()
  // A file the name does not explain waits for a choice — nothing is saved arbitrarily.
  await expect(page.getByText('לא זוהה גוון בשם הקובץ — לבדיקה')).toBeVisible()
  await expect(page.getByRole('button', { name: 'אישור ושמירת כל השיוכים' })).toBeDisabled()
  await page.getByRole('combobox').last().selectOption('render:warm-natural:paint')
  await page.getByRole('button', { name: 'אישור ושמירת כל השיוכים' }).click()
  await expect(page.getByText('3 תמונות שויכו ונשמרו')).toBeVisible()

  expect(saved!.id).toBe('theme-media:boy:3-5:dinosaurs')
  const media = saved!.data.media
  expect(Object.keys(media.renders).sort()).toEqual(['fresh-greens:covering', 'warm-natural:paint'])
  expect(Object.keys(media.teasers)).toEqual(['warm-natural'])
})

test('package page: the visualization matches the color scale and the wall type the family chose', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-fresh-greens'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'covering', roomId: '55555555-5555-4555-8555-555555555555', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'theme-media:boy:3-5:dinosaurs',
          data: {
            media: {
              teasers: {},
              renders: {
                'fresh-greens:paint': { hero: '/assets/hero-room.jpg?paint', gallery: [] },
                'fresh-greens:covering': { hero: '/assets/hero-room.jpg?covering', gallery: [] },
              },
            },
          },
        },
      ],
    }),
  )
  await page.goto(`/package/${packageId}`)
  await expect(page.locator('img[src="/assets/hero-room.jpg?covering"]').first()).toBeAttached()
  await expect(page.locator('img[src="/assets/hero-room.jpg?paint"]')).toHaveCount(0)
})

test('theme products: paste several links, details are read, existing products are recognised', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  let saved: { data: { products: { master: Record<string, { name: string; link: string; image: string }[]> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      saved = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })
  const existing = 'https://www.aliexpress.com/item/1005008082712723.html?utm=other'
  await page.route('**/api/admin/products/inspect', (route) =>
    route.fulfill({
      json: {
        products: [
          { url: 'https://he.aliexpress.com/item/555.html', key: 'aliexpress:555', title: 'Dinosaur night lamp kids', image: 'https://ae01.alicdn.com/kf/dino.jpg', price: '39.90', currency: 'ILS', available: true, supplier: 'he.aliexpress.com', problem: '', suggestedName: 'מנורת דינוזאור', suggestedSection: 'base' },
          { url: existing, key: 'aliexpress:1005008082712723', title: 'Rug', image: '', price: '', currency: '', available: null, supplier: 'aliexpress.com', problem: '', suggestedName: 'שטיח', suggestedSection: 'base' },
        ],
      },
    }),
  )

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).first().click()
  await page.getByRole('button', { name: /עריכת מוצרים וקישורים/ }).click()
  await page.getByRole('button', { name: 'הדבקת רשימת לינקים' }).click()
  await page.locator('textarea').fill(`https://he.aliexpress.com/item/555.html\n${existing}`)
  await page.getByRole('button', { name: 'שליפת פרטים' }).click()
  await expect(page.locator('input[value="מנורת דינוזאור"]')).toBeVisible()
  // The same product (by its AliExpress id, not the exact link) is already used in another theme.
  await expect(page.getByText(/המוצר כבר קיים במערכת/)).toBeVisible()
  await page.getByRole('button', { name: /הוספת 2 מוצרים לרשימה/ }).click()
  await page.getByRole('button', { name: 'שמירה ופרסום לאתר' }).click()
  await expect(page.getByText(/נשמר — כל הגרסאות/)).toBeVisible()
  const base = saved!.data.products.master.base
  expect(base.find((i) => i.name === 'מנורת דינוזאור')).toMatchObject({ link: 'https://he.aliexpress.com/item/555.html', image: 'https://ae01.alicdn.com/kf/dino.jpg' })
  // The recognised product keeps the details already entered in the system.
  const reused = base.find((i) => i.link.includes('1005008082712723'))!
  expect(reused.link).not.toContain('utm=other')
})

test('affiliate: customers get the affiliate link through the click counter', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-fresh-greens'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', roomId: '55555555-5555-4555-8555-555555555555', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  const lamp = { id: 'lamp', name: 'מנורת דינוזאור', link: 'https://he.aliexpress.com/item/555.html', image: '', affiliateFor: 'https://he.aliexpress.com/item/555.html', affiliateStatus: 'converted', affiliateLink: 'https://s.click.aliexpress.com/e/_aff555' }
  // A link changed after it was converted gets the plain link until it is converted again.
  const rug = { id: 'rug', name: 'שטיח', link: 'https://he.aliexpress.com/item/777.html', image: '', affiliateFor: 'https://he.aliexpress.com/item/old.html', affiliateStatus: 'converted', affiliateLink: 'https://s.click.aliexpress.com/e/_old' }
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [{ id: 'theme-products:boy:3-5:dinosaurs', data: { products: { version: 1, master: { base: [lamp, rug], magic: [], furniture: [] }, layers: {}, wallItems: {} } } }],
    }),
  )
  await page.goto(`/package/${packageId}`)
  const lampHref = await page.locator('.product', { hasText: 'מנורת דינוזאור' }).locator('a').first().getAttribute('href')
  expect(lampHref).toContain('/api/go?')
  expect(new URL(lampHref!, 'http://x').searchParams.get('u')).toBe('https://s.click.aliexpress.com/e/_aff555')
  expect(new URL(lampHref!, 'http://x').searchParams.get('p')).toBe(packageId)
  const rugHref = await page.locator('.product', { hasText: 'שטיח' }).locator('a').first().getAttribute('href')
  expect(new URL(rugHref!, 'http://x').searchParams.get('u')).toBe('https://he.aliexpress.com/item/777.html')
})

test('affiliate tab: shows the connection state and the report', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/affiliate/report**', (route) =>
    route.fulfill({
      json: {
        providers: [{ id: 'aliexpress', label: 'AliExpress', configured: false }],
        clicks: [
          { url: 'https://s.click.aliexpress.com/e/a', product_name: 'מנורת דינוזאור', package_id: 'dinosaurs-boy-3-5-warm-natural', created_at: new Date().toISOString() },
          { url: 'https://s.click.aliexpress.com/e/a', product_name: 'מנורת דינוזאור', package_id: 'dinosaurs-boy-3-5-warm-natural', created_at: new Date().toISOString() },
        ],
        clicksError: '',
        orders: null,
        ordersError: '',
      },
    }),
  )
  await page.goto('/admin?tab=affiliate')
  await expect(page.getByText(/AliExpress עדיין לא מחובר/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'המרת כל הקישורים לאפיליאייט' })).toBeDisabled()
  await expect(page.locator('div', { hasText: /^2הקלקות מהאתר$/ }).first()).toBeVisible()
  await expect(page.getByText('מנורת דינוזאור')).toBeVisible()
})

test('orders: search by customer or child name, and mark a test order', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const queries: string[] = []
  let testCall: unknown = null
  await page.route('**/api/admin/orders?**', (route) => {
    queries.push(new URL(route.request().url()).searchParams.get('q') ?? '')
    return route.fulfill({
      json: {
        orders: [
          {
            id: 'o1', order_number: 1042, created_at: new Date().toISOString(), email: 'dana@example.com', customer_name: 'דנה לוי', is_test: false,
            kind: 'packages', status: 'paid', subtotal: 540, discount_total: 0, total: 540, coupon_code: '', attribution: '', influencer: null,
            commission_amount: 0, voucher_packages_used: 0, payment_provider: 'mock',
            items: [{ id: 'i1', package_name: 'חבילת ספארי', theme: 'ספארי', color_preference: '', children: [{ name: 'יואב', age: 2 }], list_price: 540, price: 540, discount_type: '', is_upgrade: false, archived_at: null }],
          },
        ],
      },
    })
  })
  await page.route('**/api/admin/orders/o1/test', (route) => {
    testCall = route.request().postDataJSON()
    return route.fulfill({ json: { ok: true } })
  })

  await page.goto('/admin?tab=orders')
  await expect(page.getByText('דנה לוי')).toBeVisible()
  await expect(page.getByText('ילדים: יואב')).toBeVisible()
  await page.getByPlaceholder('שם המזמין, שם הילד, מייל או מספר הזמנה').fill('יואב')
  await expect.poll(() => queries.at(-1)).toBe('יואב')
  await page.getByRole('button', { name: /PD-1042/ }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'סימון כהזמנת ניסיון' }).click()
  await expect.poll(() => testCall).toEqual({ isTest: true })
})

test('AI visualizations: library paints and coverings, central grid, bulk approve, touch-up and history', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  await page.route('**/api/admin/ai/settings', (route) =>
    route.fulfill({ json: { prompts: { paint: 'P', coveringReplace: 'C', paintToCovering: 'PC', touchup: 'T', teaser: 'TS' }, costPerImage: 0.1, model: 'gemini-x', defaults: {} } }),
  )
  const generated: { mode: string; refs: Record<string, unknown>; prompt?: string }[] = []
  await page.route('**/api/admin/ai/generate', (route) => {
    generated.push(route.request().postDataJSON())
    return route.fulfill({ json: { url: `/assets/hero-room.jpg?ai=${generated.length}` } })
  })
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => route.fulfill({ json: { Key: 'x' } }))
  // Dinosaurs (boys 3-5): warm-natural, fresh-greens, happy-colorful, elegant-grays.
  const library = {
    colors: [
      { id: 'c1', name: 'ירוק מרווה', code: 'T-512', image: '/assets/hero-room.jpg?c1', scaleIds: ['fresh-greens'], link: 'https://paint.example/512' },
      { id: 'c2', name: 'אפור יוני', code: 'T-210', image: '', scaleIds: ['elegant-grays'], link: '' },
    ],
    coverings: [
      { id: 'p1', name: 'פסים עדינים', link: 'https://wall.example/stripes', dimensions: '53×300', notes: '', variants: [{ id: 'v1', colorName: 'ירוק', image: '/assets/hero-room.jpg?v1', scaleIds: ['fresh-greens'], link: '' }] },
    ],
  }
  const rows: Record<string, unknown> = { 'catalog:wall-library': { id: 'catalog:wall-library', data: { library } } }
  const mediaSaves: { media: { renders: Record<string, { hero: string }>; drafts?: Record<string, { url: string }>; history?: Record<string, unknown[]>; wall?: { coveringId?: string } } }[] = []
  let productsRow: { data: { products: { wallItems: Record<string, { name: string; link: string }> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      rows[body.id] = body
      if (String(body.id).startsWith('theme-media:')) mediaSaves.push(body.data)
      if (String(body.id).startsWith('theme-products:')) productsRow = body
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: Object.values(rows) })
  })
  page.on('dialog', (dialog) => dialog.accept())

  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).first().click()
  await page.getByRole('button', { name: /ניהול הדמיות וטיזרים/ }).click()
  await page.getByRole('button', { name: /יצירת הדמיות עם AI/ }).click()
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.locator('div.space-y-1', { has: page.getByText('הדמיית בסיס · קיר בצביעה', { exact: true }) }).locator('input[type="file"]').setInputFiles({ name: 'base.png', mimeType: 'image/png', buffer: png })
  await expect.poll(() => mediaSaves.length).toBeGreaterThan(0)

  // Choosing the covering fills the wall item of the product list too.
  await page.locator('select').filter({ has: page.locator('option', { hasText: 'פסים עדינים' }) }).first().selectOption('p1')
  await expect.poll(() => productsRow?.data.products.wallItems['fresh-greens:covering']?.name ?? '').toBe('חיפוי קיר: פסים עדינים · ירוק')
  expect(productsRow!.data.products.wallItems['fresh-greens:paint']).toMatchObject({ name: 'צבע לקיר המרכזי: ירוק מרווה', link: 'https://paint.example/512' })
  // Scales without a covering color are flagged.
  await expect(page.getByText('חסר רפרנס').first()).toBeVisible()

  await page.getByRole('button', { name: 'כל גרסאות החיפוי' }).click()
  await page.getByRole('button', { name: 'כל גרסאות הצביעה' }).click()
  await expect.poll(() => generated.length).toBe(4) // 1 covering (only greens has a color) + 3 paint (all but the base scale)
  expect(generated.find((g) => g.mode === 'paint-to-covering')!.refs).toMatchObject({ coveringImage: '/assets/hero-room.jpg?v1' })
  expect(generated.find((g) => g.mode === 'paint' && g.refs.colorCode === 'T-512')).toBeTruthy()
  await expect(page.getByText('ממתינה לאישור').first()).toBeVisible()
  // Candidates never reach customers before approval.
  expect(Object.keys(mediaSaves.at(-1)!.media.renders)).toEqual([])

  await page.getByRole('button', { name: /אישור כל הממתינות \(4\)/ }).click()
  await expect.poll(() => Object.keys(mediaSaves.at(-1)!.media.renders).length).toBe(4)

  // Touch-up on one approved image makes a new candidate; approving it keeps the previous one in history.
  await page.locator('td', { has: page.locator('img[src="/assets/hero-room.jpg?ai=4"]') }).locator('button').filter({ has: page.locator('img') }).first().click()
  await page.getByRole('button', { name: /תיקון נקודתי עם AI/ }).click()
  await page.getByPlaceholder(/מה לתקן בהדמיה הזו/).fill('להוסיף מדבקות כוכבים מעל המיטה')
  await page.getByRole('button', { name: /ביצוע התיקון/ }).click()
  await expect.poll(() => generated.length).toBe(5)
  expect(generated[4]).toMatchObject({ mode: 'touchup', prompt: 'להוסיף מדבקות כוכבים מעל המיטה' })
  await page.getByRole('button', { name: /אישור ההדמיה הסופית/ }).click()
  await expect.poll(() => Object.values(mediaSaves.at(-1)!.media.history ?? {}).flat().length).toBe(1)
})

test('links: Israel shipping statuses, ranked alternatives with gallery pick, and watched products', async ({ page }) => {
  await signIn(page, { is_admin: true })
  const row = (id: string, url: string, problem: string, extra: Record<string, unknown> = {}) => ({
    id, package_id: 'theme-products:boy:0-2:safari', package_name: 'ספארי · בנים 0-2', category: 'מוצרי בסיס', item_name: `מוצר ${id}`, url,
    status: problem ? 'broken' : 'ok', http_status: 200, problem, first_failed_at: null, last_checked_at: new Date().toISOString(), handled_at: null, ...extra,
  })
  const links = [
    row('1', 'https://he.aliexpress.com/item/1.html', 'לא זמין למשלוח לישראל', { shipping_status: 'none', status_changed_at: new Date().toISOString(), previous_problem: 'ok' }),
    row('2', 'https://he.aliexpress.com/item/2.html', 'הגוון או הדגם שנבחר אינו זמין'),
    row('3', 'https://he.aliexpress.com/item/3.html', '', { shipping_status: 'ok', shipping_cost: 'משלוח חינם', delivery_estimate: '7–14 ימים', variant_status: 'ok' }),
  ]
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/links', (route) => route.fulfill({ json: { links, counts: {}, lastRun: null, activeRun: null, scraping: { state: 'ok', remaining: 100, max: 1000 } } }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { linkAlerts: { email: true } } }))
  await page.route('**/api/admin/links/watched', (route) =>
    route.fulfill({ json: { watched: [{ url: 'https://he.aliexpress.com/item/9.html', name: 'שטיח ענן', reason: 'אזל מהמלאי', replacedBy: 'https://he.aliexpress.com/item/10.html', packages: ['ספארי · בנים 0-2'], since: new Date().toISOString(), status: 'available', lastCheckedAt: new Date().toISOString() }] } }),
  )
  let restored: unknown = null
  await page.route('**/api/admin/links/watched/restore', (route) => {
    restored = route.request().postDataJSON()
    return route.fulfill({ json: { result: {} } })
  })
  await page.route('**/api/admin/links/1/suggestions', (route) =>
    route.fulfill({
      json: {
        original: { name: 'מוצר 1', image: '/assets/hero-room.jpg?orig' },
        suggestions: [
          { url: 'https://www.aliexpress.com/item/50.html', source: 'search', sourceLabel: 'כנראה אותו מוצר אצל מוכר אחר · התאמה 93%', title: 'Same lamp', verified: true, image: '/assets/hero-room.jpg?a', matchScore: 93, rating: 4.8, sold: 3200, price: '₪34', shipping: 'ok', shippingCost: 'משלוח חינם', delivery: '8–15 ימים', affiliate: 'converted', score: 88 },
          { url: 'https://www.aliexpress.com/item/51.html', source: 'search', sourceLabel: 'מוצר דומה · התאמה 71%', title: 'Similar lamp', verified: true, image: '/assets/hero-room.jpg?b', matchScore: 71, rating: 4.6, sold: 400, price: '₪29', shipping: 'unknown', score: 70 },
        ],
      },
    }),
  )
  await page.route('**/api/admin/products/gallery**', (route) => route.fulfill({ json: { images: ['/assets/hero-room.jpg?g1', '/assets/hero-room.jpg?g2'] } }))
  await page.route('**/api/admin/products/store-image', (route) => route.fulfill({ json: { url: 'https://mock.supabase.co/storage/v1/object/public/package-images/products/x.jpg' } }))
  let replaced: { url: string; image: string } | null = null
  await page.route('**/api/admin/links/1/replace', (route) => {
    replaced = route.request().postDataJSON()
    return route.fulfill({ json: { result: {} } })
  })
  page.on('dialog', (dialog) => dialog.accept())

  await page.goto('/admin?tab=links')
  await expect(page.getByText('לא זמין למשלוח לישראל').first()).toBeVisible()
  await expect(page.getByText('הגוון / הדגם לא זמין')).toBeVisible()
  await expect(page.getByText(/שינה סטטוס \(היה: תקין\)/)).toBeVisible()
  await page.getByRole('button', { name: 'הכל', exact: true }).click().catch(() => undefined)
  // Watched product back in stock — restored only on request.
  await expect(page.getByText('חזר לזמינות')).toBeVisible()
  await page.getByRole('button', { name: 'החזרה לחבילות' }).click()
  await expect.poll(() => restored).toEqual({ url: 'https://he.aliexpress.com/item/9.html' })

  // Ranked alternatives with details; choose one, pick its image, replace in one step.
  const first = page.locator('div', { has: page.getByText('מוצר 1', { exact: true }) }).filter({ has: page.getByRole('button', { name: /מצאי קישור חלופי/ }) }).last()
  await first.getByRole('button', { name: /מצאי קישור חלופי/ }).click()
  await expect(page.getByText('התאמה 93%').first()).toBeVisible()
  await expect(page.getByText('3,200')).toBeVisible()
  await page.getByRole('button', { name: 'בחירה (מומלץ)' }).click()
  await page.locator('button:has(img[src="/assets/hero-room.jpg?g2"])').click()
  await page.getByRole('button', { name: 'החלפה', exact: true }).click()
  await expect.poll(() => replaced).toMatchObject({ url: 'https://www.aliexpress.com/item/50.html', image: expect.stringContaining('/package-images/products/') })
})

test('affiliate: one click converts every link, shows the summary and retries the failed ones', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/affiliate/report**', (route) =>
    route.fulfill({ json: { providers: [{ id: 'aliexpress', label: 'AliExpress', configured: true }], clicks: [], clicksError: '', orders: [], ordersError: '' } }),
  )
  const calls: unknown[] = []
  await page.route('**/api/admin/affiliate/convert-all', (route) => {
    const body = route.request().postDataJSON()
    calls.push(body)
    return route.fulfill({
      json: body.retryFailed
        ? { links: 2, converted: 2, error: 0, not_eligible: 0, no_program: 0, rows: 3, failed: [] }
        : { links: 120, converted: 100, error: 2, not_eligible: 15, no_program: 3, rows: 40, failed: [{ url: 'https://he.aliexpress.com/item/7.html', message: 'תקלה בהמרה: timeout' }] },
    })
  })
  await page.goto('/admin?tab=affiliate')
  await page.getByRole('button', { name: 'המרת כל הקישורים לאפיליאייט' }).click()
  await expect(page.getByText('100 הומרו')).toBeVisible()
  await expect(page.getByText('2 נכשלו')).toBeVisible()
  await expect(page.getByText(/15 אינם זכאים לעמלה/)).toBeVisible()
  await page.getByRole('button', { name: 'ניסיון חוזר לקישורים שנכשלו' }).click()
  await expect(page.getByText('2 הומרו')).toBeVisible()
  expect(calls).toEqual([{ retryFailed: false }, { retryFailed: true }])
})

test('wall library: paints and covering colors entered once, AI suggests the scale of each covering photo', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => route.fulfill({ json: { Key: 'x' } }))
  await page.route('**/api/admin/media/classify', (route) =>
    route.fulfill({ json: { results: [{ index: 0, scaleId: 'calming-blues', confident: true }, { index: 1, scaleId: null, confident: false }] } }),
  )
  let saved: { data: { library: { colors: { name: string; code: string }[]; coverings: { name: string; variants: { scaleIds: string[] }[] }[] } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      if (body.id === 'catalog:wall-library') saved = body
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/admin?tab=walls')
  await page.getByRole('button', { name: 'גוון צבע' }).click()
  await page.getByPlaceholder('שם הגוון', { exact: true }).fill('כחול שמיים')
  await page.getByPlaceholder(/קוד הצבע/).fill('T-330')
  await page.getByRole('button', { name: 'דוגמת חיפוי' }).click()
  await page.getByPlaceholder(/חיפוי פסים עדין/).fill('דגם א׳')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.locator('label', { hasText: 'העלאה מרוכזת של תמונות' }).locator('input[type="file"]').setInputFiles([
    { name: 'blue.png', mimeType: 'image/png', buffer: png },
    { name: 'mystery.png', mimeType: 'image/png', buffer: png },
  ])
  await expect(page.getByText('בחרו לאיזו סקלה הגוון הזה שייך')).toHaveCount(1)
  await page.getByRole('button', { name: 'שמירה' }).click()
  await expect(page.getByText('נשמר ✓')).toBeVisible()
  expect(saved!.data.library.colors[0]).toMatchObject({ name: 'כחול שמיים', code: 'T-330' })
  expect(saved!.data.library.coverings[0].variants.map((v) => v.scaleIds)).toEqual([['calming-blues'], []])
})

test('studio on the phone: save a shared product into a package and straight into its list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let items: Record<string, unknown>[] = [
    { id: 'n1', kind: 'image', url: '', image: '/assets/hero-room.jpg', title: 'השראה', note: '', price: '', supplier: '', productKey: '', folderId: 'f1', themeKeys: ['boy:3-5:dinosaurs'], createdAt: new Date().toISOString() },
  ]
  await page.route('**/api/admin/studio', (route) => route.fulfill({ json: { items, folders: [{ id: 'f1', name: 'תאורה' }] } }))
  const added: Record<string, unknown>[] = []
  await page.route('**/api/admin/studio/items', (route) => {
    const body = route.request().postDataJSON()
    added.push(body)
    const item = { id: `i${added.length}`, createdAt: new Date().toISOString(), ...body }
    items = [item, ...items]
    return route.fulfill({ json: { item } })
  })
  await page.route('**/api/admin/products/inspect', (route) =>
    route.fulfill({ json: { products: [{ url: 'https://he.aliexpress.com/item/777.html', key: 'aliexpress:777', title: 'Dino lamp', image: '/assets/hero-room.jpg?p', price: '45', currency: 'ILS', available: true, supplier: 'he.aliexpress.com', problem: '', suggestedName: 'מנורת דינוזאור', suggestedSection: 'base' }] } }),
  )
  let listSaved: { data: { products: { master: Record<string, { name: string; link: string }[]> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      if (String(body.id).startsWith('theme-products:')) listSaved = body
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto('/studio')
  await expect(page.getByRole('heading', { name: 'הסטודיו שלי' })).toBeVisible()
  await page.screenshot({ path: '/tmp/claude-0/-home-user/192f08c0-1a59-51a7-9b6f-8aab1e2d3e9b/scratchpad/studio-home.png' })
  await page.getByRole('button', { name: 'שמירת מוצר' }).click()
  await page.getByPlaceholder('https://…').fill('https://he.aliexpress.com/item/777.html')
  await page.getByPlaceholder('https://…').blur()
  await expect(page.locator('input[value="מנורת דינוזאור"]')).toBeVisible()
  await page.getByPlaceholder('חיפוש חבילה').fill('דינוזאורים')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).click()
  await page.getByPlaceholder(/הערה/).fill('הגוון החמים')
  await page.screenshot({ path: '/tmp/claude-0/-home-user/192f08c0-1a59-51a7-9b6f-8aab1e2d3e9b/scratchpad/studio-save.png', fullPage: true })
  await page.getByRole('button', { name: 'שמירה והוספה ישר לרשימת המוצרים' }).click()
  await expect.poll(() => added.length).toBe(1)
  expect(added[0]).toMatchObject({ kind: 'product', url: 'https://he.aliexpress.com/item/777.html', title: 'מנורת דינוזאור', note: 'הגוון החמים', themeKeys: ['boy:3-5:dinosaurs'], productKey: 'aliexpress:777' })
  await expect.poll(() => listSaved?.data.products.master.base.map((i) => i.name) ?? []).toContain('מנורת דינוזאור')
})

test('studio: the app can be installed and receives shares', async ({ page }) => {
  const manifest = await (await page.request.get('/studio.webmanifest')).json()
  expect(manifest.start_url).toBe('/studio')
  expect(manifest.share_target).toMatchObject({ action: '/studio/share', method: 'POST' })
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2)
  expect((await page.request.get('/studio-sw.js')).ok()).toBe(true)
})

test('product with several images: customers open them all, in the admin order', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-fresh-greens'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'paint', roomId: '55555555-5555-4555-8555-555555555555', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  const item = (name: string, extra = {}) => ({ id: name, name, link: 'https://www.aliexpress.com/item/1.html', notes: '', image: '/assets/hero-room.jpg?main', ...extra })
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'theme-products:boy:3-5:dinosaurs',
          data: { products: { master: { base: [item('מנורת קיר', { images: ['/assets/hero-room.jpg?second', '/assets/hero-room.jpg?third'] })], magic: [], furniture: [] }, layers: {} } },
        },
      ],
    }),
  )
  await page.goto(`/package/${packageId}`)
  await page.getByRole('button', { name: '3 תמונות: מנורת קיר' }).click()
  const dialog = page.getByRole('dialog', { name: 'מנורת קיר' })
  await expect(dialog.getByText('1 / 3')).toBeVisible()
  await expect(dialog.locator('img')).toHaveAttribute('src', '/assets/hero-room.jpg?main')
  await dialog.getByRole('button', { name: 'הבאה' }).click()
  await expect(dialog.locator('img')).toHaveAttribute('src', '/assets/hero-room.jpg?second')
})

test('admin: product images — add from the product gallery and choose the main image', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  await page.route('**/api/admin/products/gallery**', (route) => route.fulfill({ json: { images: ['/assets/hero-room.jpg?g1', '/assets/hero-room.jpg?g2'] } }))
  let saved: { data: { products: { master: Record<string, { name: string; image: string; images?: string[] }[]> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      if (String(body.id).startsWith('theme-products:')) saved = body
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({
      json: [
        {
          id: 'theme-products:boy:3-5:dinosaurs',
          data: { products: { master: { base: [{ id: 'x', name: 'מנורה', link: 'https://www.aliexpress.com/item/1.html', notes: '', image: '/assets/hero-room.jpg?main' }], magic: [], furniture: [] }, layers: {} } },
        },
      ],
    })
  })
  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).first().click()
  await expect(page.locator('[data-setup-steps]')).toBeVisible()
  await page.locator('[data-setup-steps]').getByRole('button', { name: /מוצרים וקישורים/ }).click()
  const images = page.locator('[data-product-images]').first()
  await images.getByRole('button', { name: 'מהגלריה' }).click()
  await images.locator('button:has(img[src="/assets/hero-room.jpg?g2"])').click()
  await images.getByRole('button', { name: 'תמונה ראשית' }).last().click()
  await page.getByRole('button', { name: /שמירה ופרסום/ }).first().click()
  await expect.poll(() => saved?.data.products.master.base[0].image).toBe('/assets/hero-room.jpg?g2')
  expect(saved!.data.products.master.base[0].images).toEqual(['/assets/hero-room.jpg?main'])
  // The setup steps stay on top: straight to the visualizations.
  await page.locator('[data-setup-steps]').getByRole('button', { name: /הדמיות וטיזרים/ }).click()
  await expect(page.locator('[data-setup-steps] [aria-current="step"]')).toContainText('הדמיות וטיזרים')
})

test('admin: site texts are edited on the page itself and customers see them', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let textsRow: { id: string; data: { texts: Record<string, string> } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      if (body.id === 'catalog:site-texts') textsRow = body
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({ json: textsRow ? [textsRow] : [] })
  })
  await page.goto('/admin?tab=texts')
  await expect(page).toHaveURL(/tab=texts/)
  await page.locator('[data-manual-edit]').getByRole('button', { name: /אודות/ }).click()
  await expect(page).toHaveURL(/\/about$/)
  const intro = page.locator('[data-site-text="about.intro"]')
  await intro.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('סטודיו קטן עם לב גדול.')
  await page.locator('[data-site-text="about.story"]').click()
  await page.getByRole('button', { name: /שמירה \(1\)/ }).click()
  await expect.poll(() => textsRow?.data.texts['about.intro']).toBe('סטודיו קטן עם לב גדול.')
  await page.getByRole('button', { name: 'יציאה' }).click()
  await expect(page.locator('[data-site-text-row="about.intro"]')).toContainText('סטודיו קטן עם לב גדול.')
})

test('site texts: customers see the saved text', async ({ page }) => {
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({ json: [{ id: 'catalog:site-texts', data: { texts: { 'about.intro': 'טקסט חדש מהאדמין', 'faq2.package.included.q': 'מה בחבילה?' } } }] }),
  )
  await page.goto('/about')
  await expect(page.getByText('טקסט חדש מהאדמין')).toBeVisible()
  await expect(page.locator('[contenteditable="true"]')).toHaveCount(0)
  await page.goto('/faq')
  await expect(page.getByRole('button', { name: 'מה בחבילה?' })).toBeVisible()
})

test('about: an image saved for an older design does not cover the approved V6 collage; a new choice does', async ({ page }) => {
  let saved: Record<string, string> = { 'about.img': 'https://mock.supabase.co/old-room.png' }
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({ json: [{ id: 'catalog:site-texts', data: { texts: saved } }] }),
  )
  await page.goto('/about')
  const hero = page.locator('main img').first()
  await expect(hero).toHaveAttribute('src', '/assets/about-hero-v6.webp')
  await page.reload()
  await expect(hero).toHaveAttribute('src', '/assets/about-hero-v6.webp')
  saved = { ...saved, 'about.img.v6': '/assets/logo-designed-to-grow.png' }
  await page.reload()
  await expect(hero).toHaveAttribute('src', '/assets/logo-designed-to-grow.png')
})

test('mobile menus: X closes, outside tap closes without moving the page, user menu and login', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // Not logged in: the user icon goes straight to login.
  await page.goto('/about')
  await page.locator('header').getByRole('link', { name: 'התחברות לאזור האישי' }).first().click()
  await expect(page).toHaveURL(/\/login$/)

  await signIn(page, { purchased_packages: [], children: [] })
  await page.goto('/')
  await page.evaluate(() => window.scrollTo(0, 1200))
  await page.waitForTimeout(200)
  const scrolled = await page.evaluate(() => window.scrollY)

  // Hamburger: X while open, the questionnaire item right under Home, logout inside, outside tap closes.
  await page.getByRole('button', { name: 'תפריט', exact: true }).click()
  await expect(page.getByRole('button', { name: 'סגירת התפריט' }).first()).toBeVisible()
  const items = await page.locator('header nav.relative').getByRole('link').allInnerTexts()
  expect(items.slice(0, 2).map((t) => t.trim())).toEqual(['בית', 'העיצוב מתחיל כאן'])
  expect(items.map((t) => t.trim())).toContain('האזור האישי')
  await expect(page.locator('header nav.relative').getByRole('button', { name: 'התנתקות' })).toBeVisible()
  await page.mouse.click(200, 700)
  await expect(page.locator('header nav.relative')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
  await expect(page).toHaveURL(/127\.0\.0\.1:5174\/$/)

  // The X itself closes it too.
  await page.getByRole('button', { name: 'תפריט', exact: true }).click()
  await page.locator('header').getByRole('button', { name: 'סגירת התפריט' }).first().click()
  await expect(page.locator('header nav.relative')).toHaveCount(0)

  // Logged in: the user icon opens a small menu.
  await page.getByRole('button', { name: 'מחובר, תפריט האזור האישי' }).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem', { name: 'האזור האישי' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'התנתקות' })).toBeVisible()
  await page.mouse.click(200, 700)
  await expect(page.getByRole('menu')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
  await page.getByRole('button', { name: 'מחובר, תפריט האזור האישי' }).click()
  await page.getByRole('menuitem', { name: 'האזור האישי' }).click()
  await expect(page).toHaveURL(/\/account$/)
})

test('admin: product models from the page, a link that opens the chosen model, and AI cleanup keeping the original', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {} } }))
  await page.route('**/api/admin/products/gallery**', (route) =>
    route.fulfill({ json: { images: ['/assets/hero-room.jpg?g1'], variants: [{ name: 'Grey', image: '/assets/hero-room.jpg?grey', skuId: '12000022222' }] } }),
  )
  await page.route('**/api/admin/products/clean-image', (route) => route.fulfill({ json: { original: '/assets/hero-room.jpg?orig', cleaned: '/assets/hero-room.jpg?clean' } }))
  let saved: { data: { products: { master: Record<string, { link: string; notes: string; image: string; originals?: Record<string, string>; variant?: { name: string } }[]> } } } | null = null
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      if (String(body.id).startsWith('theme-products:')) saved = body
      return route.fulfill({ status: 201, json: [] })
    }
    return route.fulfill({
      json: [{ id: 'theme-products:boy:3-5:dinosaurs', data: { products: { master: { base: [{ id: 'x', name: 'כרית', link: 'https://he.aliexpress.com/item/1005001.html?spm=x', notes: '', image: '/assets/hero-room.jpg?main' }], magic: [], furniture: [] }, layers: {} } } }],
    })
  })
  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).first().click()
  await page.locator('[data-setup-steps]').getByRole('button', { name: /מוצרים וקישורים/ }).click()
  const images = page.locator('[data-product-images]').first()
  await images.getByRole('button', { name: 'מהגלריה' }).click()
  await images.getByRole('button', { name: 'זה הדגם' }).click()
  await images.getByRole('button', { name: 'ניקוי התמונה ב-AI' }).first().click()
  await expect(images.locator('img[src="/assets/hero-room.jpg?clean"]')).toBeVisible()
  await page.getByRole('button', { name: /שמירה ופרסום/ }).first().click()
  await expect.poll(() => saved?.data.products.master.base[0].link).toBe('https://www.aliexpress.com/item/1005001.html?sku_id=12000022222')
  const item = saved!.data.products.master.base[0]
  expect(item.variant?.name).toBe('Grey')
  expect(item.notes).toContain('דגם: Grey')
  expect(item.image).toBe('/assets/hero-room.jpg?clean')
  expect(item.originals?.['/assets/hero-room.jpg?clean']).toBe('/assets/hero-room.jpg?orig')
})

test('admin: personal consult — master switch, Google connect, weekly hours and the slots preview', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let settings = { enabled: true, price: 290, meetingMinutes: 20, slotMinutes: 30, eligibilityDays: 90, minNoticeHours: 24, horizonDays: 30, maxPerDay: 4, rescheduleHours: 24, holdMinutes: 15, weekly: { 0: [{ from: '10:00', to: '12:00' }], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, blocked: [], designers: [] }
  const saves: typeof settings[] = []
  await page.route('**/api/admin/consult/settings', (route) => {
    if (route.request().method() === 'PUT') {
      settings = route.request().postDataJSON()
      saves.push(settings)
      return route.fulfill({ json: { settings } })
    }
    return route.fulfill({ json: { settings, google: { configured: true, connected: false, email: '', connectedAt: null } } })
  })
  await page.route('**/api/admin/consult/slots', (route) =>
    route.fulfill({ json: { calendar: 'not-connected', slots: [{ start: '2026-12-06T08:00:00.000Z', day: '2026-12-06', time: '10:00' }, { start: '2026-12-06T08:30:00.000Z', day: '2026-12-06', time: '10:30' }] } }),
  )
  await page.goto('/admin?tab=consult')
  await expect(page.getByText('שירות ייעוץ אישי | פעיל')).toBeVisible()
  await expect(page.getByRole('button', { name: /חיבור יומן Google/ })).toBeVisible()
  page.on('dialog', (d) => d.accept())
  await page.getByRole('switch').click()
  await expect.poll(() => saves.at(-1)?.enabled).toBe(false)
  await page.getByLabel('מחיר הייעוץ').fill('320')
  await page.getByRole('button', { name: 'שמירת ההגדרות' }).click()
  await expect.poll(() => saves.at(-1)?.price).toBe(320)
  await page.getByRole('button', { name: 'תצוגת המועדים הפנויים' }).click()
  await expect(page.locator('[data-slots-preview]')).toContainText('10:30')
})

test('admin: personal consult — connected calendar: test, back-from-Google message, disconnect', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const settings = { enabled: true, price: 290, meetingMinutes: 20, slotMinutes: 30, eligibilityDays: 90, minNoticeHours: 24, horizonDays: 30, maxPerDay: 4, rescheduleHours: 24, holdMinutes: 15, weekly: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, blocked: [], designers: [] }
  await page.route('**/api/admin/consult/settings', (route) =>
    route.fulfill({ json: { settings, google: { configured: true, connected: true, email: 'meet@petite-dreams.com', connectedAt: '2026-12-01T10:00:00Z' } } }),
  )
  await page.route('**/api/admin/google/test', (route) => route.fulfill({ json: { busyCount: 3 } }))
  let disconnected = false
  await page.route('**/api/admin/google/disconnect', (route) => {
    disconnected = true
    return route.fulfill({ json: { configured: true, connected: false, email: '', connectedAt: null } })
  })
  await page.route('**/api/admin/consult/slots', (route) => route.fulfill({ json: { calendar: 'checked', slots: [] } }))
  await page.goto('/admin?tab=consult&google=connected:meet@petite-dreams.com')
  await expect(page.getByText('היומן חובר ✓ meet@petite-dreams.com')).toBeVisible()
  await expect(page.locator('[data-google-card]')).toContainText('מחובר: meet@petite-dreams.com')
  await page.getByRole('button', { name: 'בדיקת חיבור' }).click()
  await expect(page.getByText('החיבור עובד ✓ — 3 אירועים תפוסים בשבוע הקרוב')).toBeVisible()
  await page.getByRole('button', { name: 'תצוגת המועדים הפנויים' }).click()
  await expect(page.locator('[data-slots-preview]')).toContainText('כולל בדיקה מול יומן Google ✓')
  await expect(page.locator('[data-slots-preview]')).toContainText('כרגע אין מועדים פנויים')
  page.on('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'ניתוק' }).click()
  await expect.poll(() => disconnected).toBe(true)
  await expect(page.getByRole('button', { name: /חיבור יומן Google/ })).toBeVisible()
})

test('admin: personal consult — hours, blocked days and designers are saved; Google errors are explained', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let settings: Record<string, unknown> = { enabled: true, price: 290, meetingMinutes: 20, slotMinutes: 30, eligibilityDays: 90, minNoticeHours: 24, horizonDays: 30, maxPerDay: 4, rescheduleHours: 24, holdMinutes: 15, weekly: { 0: [{ from: '10:00', to: '12:00' }], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, blocked: [], designers: [] }
  const saves: Record<string, any>[] = []
  await page.route('**/api/admin/consult/settings', (route) => {
    if (route.request().method() === 'PUT') {
      settings = route.request().postDataJSON()
      saves.push(settings)
      return route.fulfill({ json: { settings } })
    }
    return route.fulfill({ json: { settings, google: { configured: false, connected: false, email: '', connectedAt: null } } })
  })
  await page.route('**/api/admin/consult/slots', (route) => route.fulfill({ json: { calendar: 'invalid_grant', slots: [] } }))
  await page.goto('/admin?tab=consult&google=denied')
  await expect(page.getByText('החיבור בוטל בגוגל')).toBeVisible()
  await expect(page.locator('[data-google-card]')).toContainText('מפתחות Google לא מוגדרים בשרת')

  // Weekly hours: remove Sunday's window, add one on Tuesday and change it.
  const weekly = page.locator('[data-weekly]')
  await weekly.getByRole('button', { name: 'הסרת שעות' }).click()
  await expect(page.getByText('יש שינויים שלא נשמרו')).toBeVisible()
  await expect(page.getByRole('button', { name: 'תצוגת המועדים הפנויים' })).toBeDisabled()
  await weekly.getByRole('button', { name: 'שעות' }).nth(2).click()
  await page.getByLabel('שלישי מ').fill('16:00')
  await page.getByLabel('שלישי עד').fill('18:30')

  // A blocked day and a designer.
  await page.getByLabel('תאריך חסום').fill('2026-12-25')
  await page.getByPlaceholder('הערה (לא חובה)').fill('חג')
  await page.getByRole('button', { name: 'חסימה' }).click()
  await page.getByRole('button', { name: 'הוספת מעצבת' }).click()
  await page.getByPlaceholder('שם').fill('דנה')
  await page.getByPlaceholder('name@petite-dreams.com').fill('dana@petite-dreams.com')

  await page.getByRole('button', { name: 'שמירת ההגדרות' }).click()
  await expect.poll(() => saves.length).toBe(1)
  const saved = saves[0]
  expect(saved.weekly[0]).toEqual([])
  expect(saved.weekly[2]).toEqual([{ from: '16:00', to: '18:30' }])
  expect(saved.blocked).toEqual([{ date: '2026-12-25', note: 'חג' }])
  expect(saved.designers[0]).toMatchObject({ name: 'דנה', email: 'dana@petite-dreams.com', active: true })
  await expect(page.getByText('נשמר ✓')).toBeVisible()
  await expect(page.getByText('יש שינויים שלא נשמרו')).toBeHidden()

  // Removing them again.
  await page.getByRole('button', { name: 'הסרת חסימה' }).click()
  await page.getByRole('button', { name: 'הסרת מעצבת' }).click()
  await page.getByRole('button', { name: 'שמירת ההגדרות' }).click()
  await expect.poll(() => saves.length).toBe(2)
  expect(saves[1].blocked).toEqual([])
  expect(saves[1].designers).toEqual([])

  await page.getByRole('button', { name: 'תצוגת המועדים הפנויים' }).click()
  await expect(page.locator('[data-slots-preview]')).toContainText('בדיקת היומן נכשלה: invalid_grant')
})


test('round 6: mobile menu order with icons, Instagram and Facebook icons always, FAQ and login in the new look', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.goto('/faq')
  await page.getByRole('button', { name: 'תפריט', exact: true }).click()
  const menu = page.locator('[data-mobile-menu]')
  await expect(menu.locator('a')).toHaveText(['בית', 'העיצוב מתחיל כאן', 'שובר מתנה', 'לפני שרוכשים', 'אודות', 'התחברות לאזור האישי'])
  await expect(menu.locator('a').nth(1).locator('svg')).toHaveCount(1)
  await page.getByRole('button', { name: 'סגירת התפריט' }).first().click()

  // The approved FAQ page closes with the short footer; the social icons are on the pages with the full one.
  await page.goto('/privacy')
  // No social links saved → Instagram and Facebook icons still show (not linked yet), no TikTok.
  const social = page.locator('[data-social-icons]')
  await expect(social.getByRole('img', { name: 'אינסטגרם' })).toBeVisible()
  await expect(social.getByRole('img', { name: 'פייסבוק' })).toBeVisible()
  await expect(social.getByLabel('טיקטוק')).toHaveCount(0)

  await page.goto('/faq')
  await expect(page.getByRole('heading', { name: 'לפני שרוכשים' })).toBeVisible()
  await expect(page.locator('[data-faq-section]')).toHaveCount(4)
  const first = page.locator('[data-faq-section] button[aria-expanded]').first()
  await first.click()
  await expect(first).toHaveAttribute('aria-expanded', 'true')

  await page.goto('/login')
  await expect(page.getByText('WELCOME BACK')).toBeVisible()
  await expect(page.locator('[data-login-new]')).toContainText('עדיין אין לכם חשבון?')
  await expect(page.locator('[data-login-new]').getByRole('link', { name: 'העיצוב מתחיל כאן' })).toHaveAttribute('href', '/questionnaire')
})

test('round 6: questionnaire gender icons differ and the sibling banner is two lines', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  await page.goto('/questionnaire')
  const banner = page.locator('[data-sibling-banner]')
  await expect(banner).toContainText('15%')
  await expect(banner.locator('b')).toHaveText('הנחה על כל חדר נוסף')
  await expect(banner.locator('small')).toHaveText('בהזמנה זו')
  // Two lines (the offer, then "בהזמנה זו"), inside the phone width.
  const [b, sm] = [await banner.locator('b').boundingBox(), await banner.locator('small').boundingBox()]
  expect(sm!.y).toBeGreaterThan(b!.y)
  const box = await banner.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
})

test('questionnaire: a reload continues from the same step with the answers kept', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const events: Array<Record<string, unknown>> = []
  await page.route('**/api/events', async (route) => {
    events.push(route.request().postDataJSON())
    await route.fulfill({ json: { ok: true } })
  })
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  await page.goto('/questionnaire')
  await page.getByPlaceholder('שם הילד/ה').fill('מיה')
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.getByRole('button', { name: /^Girl/ }).click()
  await page.getByRole('button', { name: 'המשך' }).click()
  await page.getByRole('button', { name: /חדר לבת/ }).click()
  await page.getByRole('button', { name: 'המשך' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /נושא/ })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: /נושא/ })).toBeVisible()
  await page.getByRole('button', { name: 'חזרה' }).click()
  await expect(page.getByRole('button', { name: /חדר לבת/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'המשך' })).toBeEnabled()
  // The reload did not start a new questionnaire session.
  expect(events.filter((event) => event.event === 'start')).toHaveLength(1)

  // Damaged saved answers are ignored: the questionnaire simply starts again.
  await page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem('pd_questionnaire_progress') || '{}')
    saved.rooms[0].children = null
    sessionStorage.setItem('pd_questionnaire_progress', JSON.stringify(saved))
  })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'למי מעצבים את החדר?' })).toBeVisible()
})

test('questionnaire wall step: the two choices one under the other, images replaceable from admin edit mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.addInitScript(() => {
    localStorage.setItem('pd_cookie_consent', 'accepted')
    sessionStorage.setItem('pd-edit-texts', '1')
  })
  await page.goto('/questionnaire?editWall=1')
  await expect(page.getByRole('heading', { level: 1, name: /הקיר המרכזי/ })).toBeVisible()
  // As in the design: the two choices one under the other, full width.
  const [covering, paint] = await Promise.all([
    page.locator('[data-wall="covering"]').boundingBox(),
    page.locator('[data-wall="paint"]').boundingBox(),
  ])
  expect(paint!.y).toBeGreaterThan(covering!.y + covering!.height - 2)
  expect(await page.locator('[data-site-image="questionnaire.wallCoveringImg"]').count()).toBe(1)
  expect(await page.locator('[data-site-image="questionnaire.wallPaintImg"]').count()).toBe(1)
  await expect(page.locator('img[src="/assets/wall-panel-v5.jpg"]')).toBeVisible()
  await expect(page.locator('[data-wall-note]')).toHaveText('ההדמיות נועדו להמחשת סוג הקיר המרכזי בלבד ואינן משקפות את עיצוב החדר עצמו')
  await page.locator('[data-wall="covering"] .name').click()
  await expect(page.getByRole('button', { name: 'המשך' })).toBeEnabled()
})

test('site agent: a design change is previewed for the admin only, published for everyone, and can be switched off', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  let savedTexts: Record<string, string> = {}
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body?.id === 'catalog:site-texts') savedTexts = body.data.texts
      return route.fulfill({ status: 201, json: [] })
    }
    // Both the single-row read and the full catalog read contain the site-texts row.
    const row = { id: 'catalog:site-texts', sort_order: 100006, data: { id: 'catalog:site-texts', name: 'טקסטים באתר', texts: savedTexts } }
    return route.fulfill({ json: Object.keys(savedTexts).length ? [row] : [] })
  })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const asked: Array<Record<string, unknown>> = []
  await page.route('**/api/admin/ai-design/style', async (route) => {
    asked.push(route.request().postDataJSON())
    await route.fulfill({
      json: { css: 'html[data-route="/questionnaire"] h1 { color: rgb(200, 0, 0) !important; }', summary: 'צבעתי את הכותרת באדום.', scope: 'page' },
    })
  })

  await page.goto('/admin?tab=site')
  await page.getByText(/פתיחת הסוכן מתוך עמוד באתר/).click()
  await page.locator('[data-agent-pages]').getByRole('button', { name: 'השאלון' }).click()
  await expect(page).toHaveURL(/\/questionnaire$/)
  const panel = page.locator('[data-ai-panel]')
  await expect(panel).toBeVisible()
  const heading = page.getByRole('heading', { level: 1, name: 'למי מעצבים את החדר?' })
  const before = await heading.evaluate((el) => getComputedStyle(el).color)

  await panel.getByPlaceholder(/מה לשנות בעמוד הזה/).fill('הכותרת באדום')
  await panel.getByRole('button', { name: 'שליחה' }).click()
  await expect(panel.getByText('צבעתי את הכותרת באדום.')).toBeVisible()
  await expect(heading).toHaveCSS('color', 'rgb(200, 0, 0)')
  expect(asked[0]).toMatchObject({ request: 'הכותרת באדום', path: '/questionnaire' })
  expect(String(asked[0].outline)).toContain('למי מעצבים את החדר?')
  expect(savedTexts['ai.styles']).toBeUndefined()

  // Not published yet: cancelling brings the page back.
  await panel.getByRole('button', { name: 'ביטול ההצעה' }).click()
  await expect(heading).toHaveCSS('color', before)

  await panel.getByPlaceholder(/מה לשנות בעמוד הזה/).fill('בכל זאת באדום')
  await panel.getByRole('button', { name: 'שליחה' }).click()
  await expect(heading).toHaveCSS('color', 'rgb(200, 0, 0)')
  await panel.getByRole('button', { name: 'פרסום לכולם' }).click()
  await expect(panel.getByText(/פורסם/)).toBeVisible()
  const published = JSON.parse(savedTexts['ai.styles'])
  expect(published).toHaveLength(1)
  expect(published[0]).toMatchObject({ enabled: true, path: '/questionnaire' })
  await expect(page.locator('style[data-ai-styles]')).toHaveCount(1)
  await expect(heading).toHaveCSS('color', 'rgb(200, 0, 0)')

  // The admin list switches it off; the admin panel itself is never restyled.
  await panel.getByRole('button', { name: /שינויים שפורסמו/ }).click()
  await expect(page).toHaveURL(/tab=site/)
  await expect(page.locator('[data-ai-panel]')).toHaveCount(0)
  const row = page.locator('[data-ai-change]').first()
  await expect(row).toContainText('בכל זאת באדום')
  await row.getByRole('checkbox').click()
  await expect.poll(() => JSON.parse(savedTexts['ai.styles'])[0].enabled).toBe(false)
})

test('site agent: changes texts and images, with a picture attached in the chat, published together', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  let savedTexts: Record<string, string> = {}
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body?.id === 'catalog:site-texts') savedTexts = body.data.texts
      return route.fulfill({ status: 201, json: [] })
    }
    const row = { id: 'catalog:site-texts', sort_order: 100006, data: { id: 'catalog:site-texts', name: 'טקסטים באתר', texts: savedTexts } }
    return route.fulfill({ json: Object.keys(savedTexts).length ? [row] : [] })
  })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP8z8DAwMDAxMDAwMAAAB8AAgH0pRwnAAAAAElFTkSuQmCC', 'base64')
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ body: png, contentType: 'image/png' })
      : route.fulfill({ json: { Key: 'package-images/package-gallery/new.png' } }),
  )
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const asked: Array<Record<string, any>> = []
  await page.route('**/api/admin/ai-design/style', async (route) => {
    const body = route.request().postDataJSON()
    asked.push(body)
    await route.fulfill({
      json: {
        css: '',
        texts: { 'about.intro': 'סטודיו קטן עם לב ענק.' },
        images: { [body.images[0].key]: body.attachments[0].url },
        summary: 'עדכנתי את הפתיח והחלפתי את התמונה.',
        scope: 'page',
      },
    })
  })

  await page.goto('/admin?tab=site')
  await page.getByText(/פתיחת הסוכן מתוך עמוד באתר/).click()
  await page.locator('[data-agent-pages]').getByRole('button', { name: 'אודות' }).click()
  await expect(page).toHaveURL(/\/about$/)
  const panel = page.locator('[data-ai-panel]')
  // A small picture attached in the chat.
  await panel.locator('[data-agent-file]').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: png })
  await expect(panel.locator('[data-agent-attachments] img')).toHaveCount(1)
  await panel.getByPlaceholder(/מה לשנות בעמוד הזה/).fill('תחליפי את התמונה לזו ששלחתי ותכתבי פתיח חם יותר')
  await panel.getByRole('button', { name: 'שליחה' }).click()
  await expect(panel.getByText('עדכנתי את הפתיח והחלפתי את התמונה.')).toBeVisible()

  const sent = asked[0]
  expect(sent.texts.some((t: { key: string }) => t.key === 'about.intro')).toBe(true)
  expect(sent.images.length).toBeGreaterThan(0)
  const uploaded: string = sent.attachments[0].url
  expect(uploaded).toMatch(/^https:\/\/mock\.supabase\.co\/storage\/v1\/object\/public\/package-images\/package-gallery\/.+\.png$/)
  expect(sent.attachments[0].dataUrl).toMatch(/^data:image\/jpeg;base64,/)
  const imageKey = sent.images[0].key

  // Previewed only for her, not saved yet.
  await expect(page.locator('[data-site-text="about.intro"]')).toHaveText('סטודיו קטן עם לב ענק.')
  await expect(page.locator(`img[data-site-image="${imageKey}"]`)).toHaveAttribute('src', uploaded)
  await expect(panel.locator('[data-agent-draft]')).toContainText('טקסט אחד ותמונה אחת')
  expect(savedTexts['about.intro']).toBeUndefined()

  await panel.getByRole('button', { name: 'פרסום לכולם' }).click()
  await expect(panel.getByText(/פורסם/)).toBeVisible()
  expect(savedTexts['about.intro']).toBe('סטודיו קטן עם לב ענק.')
  expect(savedTexts[imageKey]).toBe(uploaded)
  expect(savedTexts['ai.styles']).toBeUndefined()
})

test('site agent from the admin: one box, the agent reads every page, the change is made at once and can be undone', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  let savedTexts: Record<string, string> = {}
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body?.id === 'catalog:site-texts') savedTexts = body.data.texts
      return route.fulfill({ status: 201, json: [] })
    }
    const row = { id: 'catalog:site-texts', sort_order: 100006, data: { id: 'catalog:site-texts', name: 'טקסטים באתר', texts: savedTexts } }
    return route.fulfill({ json: Object.keys(savedTexts).length ? [row] : [] })
  })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const asked: Array<Record<string, any>> = []
  await page.route('**/api/admin/ai-design/style', async (route) => {
    asked.push(route.request().postDataJSON())
    await route.fulfill({
      json: {
        css: 'html[data-route="/about"] h1 { color: rgb(0, 120, 0) !important; }',
        texts: { 'about.intro': 'סטודיו קטן עם לב ענק.' },
        images: {},
        summary: 'שיניתי את הפתיח בעמוד אודות וצבעתי את הכותרת בירוק.',
        scope: 'page',
      },
    })
  })

  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('בעמוד אודות תכתבי פתיח חם יותר והכותרת בירוק')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText(/שיניתי את הפתיח בעמוד אודות/)).toBeVisible({ timeout: 45000 })

  // The agent was given every page, with its editable texts.
  const pages = asked[0].pages as Array<{ path: string; texts: { key: string }[] }>
  expect(pages.map((p) => p.path)).toEqual(['/', '/about', '/faq', '/tips', '/gift', '/questionnaire', '/terms', '/privacy', '/admin'])
  expect(pages.find((p) => p.path === '/about')!.texts.some((t) => t.key === 'about.intro')).toBe(true)

  // Changed at once, no publish step.
  expect(savedTexts['about.intro']).toBe('סטודיו קטן עם לב ענק.')
  const styles = JSON.parse(savedTexts['ai.styles'])
  expect(styles).toHaveLength(1)
  expect(styles[0]).toMatchObject({ path: '/about', enabled: true })

  // Undo puts everything back.
  await agent.getByRole('button', { name: 'ביטול השינוי' }).click()
  await expect(agent.getByText('בוטל, האתר חזר למצב הקודם')).toBeVisible()
  expect(savedTexts['about.intro']).toBeUndefined()
  expect(savedTexts['ai.styles']).toBeUndefined()
})

test('site agent: any text the site shows, also in the admin itself, is replaced at once and the undo brings it back', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  let savedTexts: Record<string, string> = {}
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body?.id === 'catalog:site-texts') savedTexts = body.data.texts
      return route.fulfill({ status: 201, json: [] })
    }
    const row = { id: 'catalog:site-texts', sort_order: 100006, data: { id: 'catalog:site-texts', name: 'טקסטים באתר', texts: savedTexts } }
    return route.fulfill({ json: Object.keys(savedTexts).length ? [row] : [] })
  })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const asked: Array<Record<string, any>> = []
  await page.route('**/api/admin/ai-design/style', async (route) => {
    asked.push(route.request().postDataJSON())
    await route.fulfill({
      json: {
        css: '',
        texts: {},
        images: {},
        replacements: [{ find: 'כותבים מה לשנות באתר, טקסט, תמונה, צבע, גודל, והסוכן משנה מיד. אפשר להעלות תמונות, סרטונים וקבצי PDF ולבקש לשים אותם באתר. כל שינוי אפשר לבטל בלחיצה.', replace: 'פשוט כותבים מה רוצים לשנות.', page: '/admin' }],
        summary: 'שיניתי את ההסבר בראש מסך הסוכן.',
        scope: 'page',
      },
    })
  })

  await page.goto('/admin?tab=site')
  await expect(page.getByRole('heading', { name: 'סוכן העריכה של האתר' })).toBeVisible()
  const agent = page.locator('[data-site-agent]')
  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('תקצר את ההסבר למעלה')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('שיניתי את ההסבר בראש מסך הסוכן.')).toBeVisible({ timeout: 45000 })

  // The admin screen she is on was sent too, with its visible texts.
  const admin = (asked[0].pages as Array<{ path: string; visible: string[] }>).find((p) => p.path === '/admin')!
  expect(admin.visible).toContain('כותבים מה לשנות באתר, טקסט, תמונה, צבע, גודל, והסוכן משנה מיד. אפשר להעלות תמונות, סרטונים וקבצי PDF ולבקש לשים אותם באתר. כל שינוי אפשר לבטל בלחיצה.')
  expect(asked[0].pages.find((p: { path: string }) => p.path === '/about').visible.length).toBeGreaterThan(0)

  await expect(page.getByText('פשוט כותבים מה רוצים לשנות.')).toBeVisible()
  expect(JSON.parse(savedTexts['ai.replacements'])[0]).toMatchObject({ path: '/admin', replace: 'פשוט כותבים מה רוצים לשנות.' })

  await agent.getByRole('button', { name: 'ביטול השינוי' }).click()
  await expect(agent.getByText('בוטל, האתר חזר למצב הקודם')).toBeVisible()
  expect(savedTexts['ai.replacements']).toBeUndefined()
})

test('site agent: a change that needs code is built as a test first, only then goes live, and can be undone', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/ai-design/style', (route) =>
    route.fulfill({ json: { needsCode: true, css: '', texts: {}, images: {}, replacements: [], summary: '', scope: 'site' } }),
  )
  const calls: Array<{ path: string; body: Record<string, any> | null }> = []
  await page.route('**/api/admin/code-agent/**', async (route) => {
    const url = new URL(route.request().url())
    calls.push({ path: url.pathname, body: route.request().method() === 'POST' ? route.request().postDataJSON() : null })
    if (url.pathname.endsWith('/step')) {
      // The first round reads the code, the second edits and finishes.
      if (!route.request().postDataJSON().state) return route.fulfill({ json: { done: false, state: { messages: [1] }, activity: ['מחפש בקוד: gift-card', 'קורא את AiDesignTab.tsx'] } })
      return route.fulfill({ json: { done: true, committed: true, sha: 'a'.repeat(40), files: ['src/components/admin/AiDesignTab.tsx'], summary: 'הורדתי את הכוכב מהכותרת.', activity: ['עורך את AiDesignTab.tsx'] } })
    }
    if (url.pathname.endsWith('/status')) return route.fulfill({ json: { state: 'success' } })
    if (url.pathname.endsWith('/publish')) return route.fulfill({ json: { sha: 'c'.repeat(40) } })
    return route.fulfill({ json: { sha: 'b'.repeat(40) } })
  })

  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('תורידי את הכוכב מהכותרת')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('הורדתי את הכוכב מהכותרת.')).toBeVisible({ timeout: 45000 })
  // First a test build (the live site untouched), then it goes live.
  await expect(agent.locator('[data-agent-deploy="checking"]')).toBeVisible()
  await expect(agent.locator('[data-agent-deploy="pending"]')).toBeVisible({ timeout: 20000 })
  await expect(agent.locator('[data-agent-deploy="success"]')).toBeVisible({ timeout: 20000 })
  const order = calls.map((c) => c.path.split('/').pop())
  expect(order.indexOf('publish')).toBeGreaterThan(order.indexOf('status'))
  expect(calls.find((c) => c.path.endsWith('/publish'))!.body).toEqual({ sha: 'a'.repeat(40) })

  const steps = calls.filter((c) => c.path.endsWith('/step'))
  expect(steps).toHaveLength(2)
  expect(steps[0].body).toMatchObject({ request: 'תורידי את הכוכב מהכותרת' })
  expect(steps[0].body!.screen).toContain('סוכן העריכה של האתר')
  expect(steps[1].body!.state).toEqual({ messages: [1] })
  await agent.getByText('מה עשיתי בקוד (3 צעדים)').click()
  await expect(agent.getByText('• עורך את AiDesignTab.tsx')).toBeVisible()

  await agent.getByRole('button', { name: 'ביטול השינוי' }).click()
  await expect(agent.getByText('בוטל, האתר חזר למצב הקודם')).toBeVisible()
  // Undo puts back the live change.
  expect(calls.find((c) => c.path.endsWith('/undo'))!.body).toEqual({ sha: 'c'.repeat(40) })
})

test('site agent: she uploads a video, it is kept in her uploads and goes to the code agent to be put on the site', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  let savedTexts: Record<string, string> = {}
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body?.id === 'catalog:site-texts') savedTexts = body.data.texts
      return route.fulfill({ status: 201, json: [] })
    }
    const row = { id: 'catalog:site-texts', sort_order: 100006, data: { id: 'catalog:site-texts', name: 'טקסטים באתר', texts: savedTexts } }
    return route.fulfill({ json: Object.keys(savedTexts).length ? [row] : [] })
  })
  const uploaded: string[] = []
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.alloc(0) })
    uploaded.push(new URL(route.request().url()).pathname)
    return route.fulfill({ json: { Key: 'x' } })
  })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const asked: Array<Record<string, any>> = []
  await page.route('**/api/admin/ai-design/style', async (route) => {
    asked.push(route.request().postDataJSON())
    await route.fulfill({ json: { needsCode: true, css: '', texts: {}, images: {}, replacements: [], summary: '', scope: 'site' } })
  })
  const steps: Array<Record<string, any>> = []
  await page.route('**/api/admin/code-agent/step', async (route) => {
    steps.push(route.request().postDataJSON())
    await route.fulfill({ json: { done: true, committed: true, sha: 'a'.repeat(40), files: ['src/pages/HomePage.tsx'], summary: 'הוספתי את הסרטון לעמוד הבית.', activity: ['עורך את HomePage.tsx'] } })
  })
  await page.route('**/api/admin/code-agent/status**', (route) => route.fulfill({ json: { state: 'pending' } }))

  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  await agent.locator('[data-agent-file]').setInputFiles({ name: 'room-tour.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fake video') })
  await expect(agent.locator('[data-agent-attachment="video"]')).toBeVisible()
  expect(uploaded[0]).toMatch(/package-images\/site-media\/.+\.mp4$/)

  // Kept in her uploads library.
  await agent.locator('[data-agent-library] summary').click()
  await expect(agent.getByText('סרטון: room-tour.mp4')).toBeVisible()
  expect(JSON.parse(savedTexts['ai.media'])[0]).toMatchObject({ name: 'room-tour.mp4', kind: 'video' })

  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('תוסיפי את הסרטון לעמוד הבית מתחת לכותרת')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('הוספתי את הסרטון לעמוד הבית.')).toBeVisible({ timeout: 45000 })

  expect(asked[0].attachments[0]).toMatchObject({ name: 'room-tour.mp4', kind: 'video' })
  expect(asked[0].attachments[0].dataUrl).toBeUndefined()
  expect(steps[0].attachments[0]).toMatchObject({ name: 'room-tour.mp4', kind: 'video' })
  expect(steps[0].attachments[0].url).toMatch(/site-media\/.+\.mp4$/)
  expect(steps[0].media[0]).toMatchObject({ name: 'room-tour.mp4', kind: 'video' })
})

test('site agent: a file that is too big is stopped before uploading, with a clear message', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let uploads = 0
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => {
    uploads++
    return route.fulfill({ json: { Key: 'x' } })
  })
  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  const big = path.join(os.tmpdir(), `big-${Date.now()}.mp4`)
  fs.writeFileSync(big, '')
  fs.truncateSync(big, 501 * 1024 * 1024)
  await agent.locator('[data-agent-file]').setInputFiles(big)
  fs.unlinkSync(big)
  await expect(agent.getByText(/"big-\d+\.mp4" גדול מדי \(501MB\)/)).toBeVisible()
  expect(uploads).toBe(0)
})

test('site agent: a big video from the phone gallery (no file type) goes up in resumable pieces with progress', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => route.fulfill(route.request().method() === 'POST' ? { status: 201, json: [] } : { json: [] }))
  const created: Record<string, string> = {}
  let received = 0
  let simple = 0
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => {
    if (route.request().method() !== 'GET') simple++
    return route.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.alloc(0) })
  })
  await page.route('https://mock.supabase.co/storage/v1/upload/resumable**', async (route) => {
    const req = route.request()
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Location, Upload-Offset, Upload-Length', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (req.method() === 'POST') {
      for (const pair of (req.headers()['upload-metadata'] ?? '').split(',')) {
        const [k, v] = pair.split(' ')
        created[k] = Buffer.from(v ?? '', 'base64').toString()
      }
      received = Number(req.headers()['content-length'] ?? 0)
      return route.fulfill({ status: 201, headers: { ...cors, Location: 'https://mock.supabase.co/storage/v1/upload/resumable/abc', 'Upload-Offset': String(received) } })
    }
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { ...cors, 'Upload-Offset': String(received), 'Upload-Length': String(20 * 1024 * 1024) } })
    received = Number(req.headers()['upload-offset']) + (req.postDataBuffer()?.length ?? 0)
    await new Promise((r) => setTimeout(r, 150))
    return route.fulfill({ status: 204, headers: { ...cors, 'Upload-Offset': String(received) } })
  })
  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  await agent.locator('[data-agent-file]').setInputFiles({ name: 'IMG_4821.MOV', mimeType: '', buffer: Buffer.alloc(20 * 1024 * 1024) })
  await expect(agent.locator('[data-agent-upload-progress]')).toContainText(/מעלה סרטון… \d+%/)
  await expect(agent.locator('[data-agent-attachment="video"]')).toBeVisible({ timeout: 30000 })
  expect(received).toBe(20 * 1024 * 1024)
  expect(simple).toBe(0)
  expect(created).toMatchObject({ bucketName: 'package-images', contentType: 'video/quicktime' })
  expect(created.objectName).toMatch(/^site-media\/.+\.mov$/)
})

test('site agent: the conversation stays after a refresh, and the hidden page copies never use the admin login', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  // Requests from the hidden copies (they carry agentSnapshot in the page address) must go out as a visitor.
  const frameAuth: string[] = []
  await page.route('https://mock.supabase.co/rest/v1/**', (route) => {
    const frame = route.request().frame()
    if (frame !== page.mainFrame() && frame.url().includes('agentSnapshot')) frameAuth.push(route.request().headers()['authorization'] ?? '')
    return route.fallback()
  })
  await page.route('**/api/admin/ai-design/style', (route) =>
    route.fulfill({ json: { css: '', texts: {}, images: {}, replacements: [], summary: 'לא היה צריך לשנות כלום.', scope: 'site' } }),
  )
  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('בדיקה')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('לא היה צריך לשנות כלום.')).toBeVisible({ timeout: 45000 })
  expect(frameAuth.length).toBeGreaterThan(0)
  const subject = (h: string) => {
    try {
      return JSON.parse(Buffer.from(h.replace(/^Bearer /, '').split('.')[1] ?? '', 'base64url').toString()).sub
    } catch {
      return undefined
    }
  }
  expect(frameAuth.filter((h) => subject(h) === USER_ID)).toEqual([])
  // The admin's own login is untouched.
  expect(await page.evaluate(() => Boolean(localStorage.getItem('sb-mock-auth-token')))).toBe(true)

  await page.reload()
  await expect(agent.getByText('לא היה צריך לשנות כלום.')).toBeVisible()
  await expect(agent.getByText('בדיקה', { exact: true })).toBeVisible()
  await agent.getByRole('button', { name: 'שיחה חדשה' }).click()
  await expect(agent.getByText('לא היה צריך לשנות כלום.')).toHaveCount(0)
})

test('site agent: a change that does not build never reaches the site, and the agent fixes it once with the build errors', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/admin/ai-design/style', (route) =>
    route.fulfill({ json: { needsCode: true, css: '', texts: {}, images: {}, replacements: [], summary: '', scope: 'site' } }),
  )
  const calls: Array<{ path: string; body: Record<string, any> | null; query: string }> = []
  let attempt = 0
  await page.route('**/api/admin/code-agent/**', async (route) => {
    const url = new URL(route.request().url())
    calls.push({ path: url.pathname, query: url.search, body: route.request().method() === 'POST' ? route.request().postDataJSON() : null })
    if (url.pathname.endsWith('/step')) {
      attempt++
      return route.fulfill({ json: { done: true, committed: true, sha: (attempt === 1 ? '1' : '2').repeat(40), files: ['src/pages/LandingPage.tsx'], summary: `ניסיון ${attempt}: שיניתי את דף הבית.`, activity: ['עורך את LandingPage.tsx'] } })
    }
    if (url.pathname.endsWith('/status')) {
      const sha = url.searchParams.get('sha')!
      if (sha.startsWith('1')) return route.fulfill({ json: { state: 'failure', errors: ["src/pages/LandingPage.tsx(49,10): error TS6133: 'scrollToSection' is declared but its value is never read."] } })
      return route.fulfill({ json: { state: 'success' } })
    }
    if (url.pathname.endsWith('/publish')) return route.fulfill({ json: { sha: 'c'.repeat(40) } })
    return route.fulfill({ json: { ok: true } })
  })

  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('תורידי את הכפתור מעל הסרטון')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('ניסיון 1: שיניתי את דף הבית.')).toBeVisible({ timeout: 45000 })
  await expect(agent.locator('[data-agent-deploy="failure"]').first()).toBeVisible({ timeout: 20000 })
  // The failed attempt was dropped (never published), and the agent tried again with the errors.
  expect(calls.find((c) => c.path.endsWith('/discard'))!.body).toEqual({ sha: '1'.repeat(40) })
  await expect(agent.getByText('ניסיון 2: שיניתי את דף הבית.')).toBeVisible({ timeout: 20000 })
  const second = calls.filter((c) => c.path.endsWith('/step'))[1]
  expect(second.body!.buildErrors[0]).toContain('scrollToSection')
  expect(second.body!.request).toBe('תורידי את הכפתור מעל הסרטון')
  await expect(agent.locator('[data-agent-deploy="success"]')).toBeVisible({ timeout: 30000 })
  expect(calls.filter((c) => c.path.endsWith('/publish')).map((c) => c.body)).toEqual([{ sha: '2'.repeat(40) }])
})

test('site agent: a brief sent in parts is saved as notes (not code) and given to the agent when she says to start', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  let savedTexts: Record<string, string> = {}
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body?.id === 'catalog:site-texts') savedTexts = body.data.texts
      return route.fulfill({ status: 201, json: [] })
    }
    const row = { id: 'catalog:site-texts', sort_order: 100006, data: { id: 'catalog:site-texts', name: 'טקסטים באתר', texts: savedTexts } }
    return route.fulfill({ json: Object.keys(savedTexts).length ? [row] : [] })
  })
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  let call = 0
  await page.route('**/api/admin/ai-design/style', (route) => {
    call++
    if (call === 1) return route.fulfill({ json: { note: { title: 'בריף דף הבית — חלק 1 מתוך 2' }, css: '', texts: {}, images: {}, replacements: [], summary: 'שמרתי את חלק 1 מתוך 2.', scope: 'site' } })
    return route.fulfill({ json: { needsCode: true, css: '', texts: {}, images: {}, replacements: [], summary: '', scope: 'site' } })
  })
  const steps: Array<Record<string, any>> = []
  await page.route('**/api/admin/code-agent/step', (route) => {
    steps.push(route.request().postDataJSON())
    return route.fulfill({ json: { done: true, committed: false, summary: 'בדקתי.', activity: [] } })
  })

  await page.goto('/admin?tab=site')
  const agent = page.locator('[data-site-agent]')
  const long = `חלק 1 מתוך 2 — שמור, אל תתחיל.\n${'מקטע: כותרת וטקסט. '.repeat(400)}סוף.`
  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill(long)
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('שמרתי את חלק 1 מתוך 2. ✓')).toBeVisible({ timeout: 45000 })
  // Saved in full (no cutting at 2,000 characters), outside the code.
  const notes = JSON.parse(savedTexts['ai.notes'])
  expect(notes[0]).toMatchObject({ title: 'בריף דף הבית — חלק 1 מתוך 2', text: long })
  await agent.locator('[data-agent-notes] summary').first().click()
  await expect(agent.getByText('בריף דף הבית — חלק 1 מתוך 2')).toBeVisible()

  await agent.getByRole('textbox', { name: 'מה לשנות באתר?' }).fill('תתחיל לפי הבריף')
  await agent.getByRole('button', { name: 'שליחה' }).click()
  await expect(agent.getByText('בדקתי.')).toBeVisible({ timeout: 45000 })
  expect(steps[0].notes[0]).toEqual({ title: 'בריף דף הבית — חלק 1 מתוך 2', text: long })
})

test('site agent: a huge picture is shrunk before uploading so the site stays fast', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const widths: number[] = []
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) })
    const body = route.request().postDataBuffer()
    // PNG width: bytes 16–19 of the file (inside the IHDR chunk); the upload may be wrapped in a form.
    const at = body ? body.indexOf(Buffer.from('IHDR')) : -1
    if (body && at > 0) widths.push(body.readUInt32BE(at + 4))
    return route.fulfill({ json: { Key: 'x' } })
  })
  await page.goto('/admin?tab=site')
  const big = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 5712
    c.height = 40
    const ctx = c.getContext('2d')!
    for (let x = 0; x < c.width; x += 4) {
      ctx.fillStyle = `hsl(${x % 360} 70% 50%)`
      ctx.fillRect(x, 0, 4, 40)
    }
    return c.toDataURL('image/png').split(',')[1]
  })
  await page.locator('[data-agent-file]').setInputFiles({ name: 'camera.png', mimeType: 'image/png', buffer: Buffer.from(big, 'base64') })
  await expect(page.locator('[data-agent-attachment="image"]')).toBeVisible()
  expect(widths).toEqual([2560])
})

test('on a phone, something too wide on a page never makes the page scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.route('**/api/**', (route) => route.fulfill({ json: {} }))
  await page.goto('/')
  await expect(page.locator('main').first()).toBeVisible()
  await page.evaluate(() => {
    const wide = document.createElement('div')
    wide.style.cssText = 'display:flex;flex-wrap:nowrap'
    wide.innerHTML = '<div style="width:360px;flex:none;height:20px"></div><div style="width:360px;flex:none;height:20px"></div>'
    document.querySelector('main')!.appendChild(wide)
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.mouse.wheel(500, 0)
  expect(await page.evaluate(() => Math.abs(window.scrollX))).toBe(0)
})

test('home: the opening video has a sound button that turns its sound on and off', async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ json: {} }))
  await page.goto('/')
  const video = page.locator('[data-hero-video]')
  const button = page.locator('[data-hero-sound]')
  await expect(button).toBeVisible()
  if (await video.evaluate((v: HTMLVideoElement) => v.muted)) {
    await expect(button).toHaveAttribute('aria-label', 'הפעלת הסאונד')
    await button.click()
    expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false)
  }
  await expect(button).toHaveAttribute('aria-label', 'השתקת הסאונד')
  await button.click()
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true)
  await expect(button).toHaveAttribute('aria-label', 'הפעלת הסאונד')
})

test('home: the "how it works" video is a wide cover that opens full screen from the start and returns to the same place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/**', (route) => route.fulfill({ json: {} }))
  await page.goto('/')
  const cover = page.locator('[data-how-it-works-cover]')
  await cover.scrollIntoViewIfNeeded()
  const box = (await cover.boundingBox())!
  expect(Math.round(box.x)).toBe(0)
  expect(Math.round(box.width)).toBe(390)
  expect(Math.round((box.width / box.height) * 9)).toBe(16)
  const y = await page.evaluate(() => window.scrollY)
  await cover.click()
  const video = page.locator('[data-how-it-works-player] video')
  await expect(video).toBeVisible()
  expect(await video.evaluate((v: HTMLVideoElement) => ({ autoplay: v.autoplay, muted: v.muted, fit: getComputedStyle(v).objectFit }))).toEqual({ autoplay: true, muted: false, fit: 'contain' })
  await page.getByRole('button', { name: 'סגירת הסרטון' }).click()
  await expect(page.locator('[data-how-it-works-player]')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(y)
})

test('gift page: the approved V15 gift card picture', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 860 })
  await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/vouchers/prices', (r) => r.fulfill({ json: { maxPackages: 5, prices: { 1: 540, 2: 972, 3: 1404, 4: 1836, 5: 2268 } } }))
  await page.goto('/gift')
  // Gift Checkout V15: the approved Gift Card v8 photo (QA V3 handoff), on the page's own stone background.
  const img = page.locator('img.gift-hero-photo')
  await img.scrollIntoViewIfNeeded()
  await expect(img).toHaveAttribute('src', '/assets/gift/gift-card-v8.webp')
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(400)
  await page.screenshot({ path: '/tmp/claude-0/-home-user/192f08c0-1a59-51a7-9b6f-8aab1e2d3e9b/scratchpad/gift.png' })
})

test('admin package: the main design media can be a video, uploaded in resumable pieces and shown as a video', async ({ page }) => {
  await signIn(page, { is_admin: true })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/admin/**', (route) => route.fulfill({ json: {} }))
  const created: Record<string, string> = {}
  let received = 0
  await page.route('https://mock.supabase.co/storage/v1/object/public/**', (route) => route.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.alloc(0) }))
  await page.route('https://mock.supabase.co/storage/v1/upload/resumable**', async (route) => {
    const req = route.request()
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Location, Upload-Offset, Upload-Length', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (req.method() === 'POST') {
      for (const pair of (req.headers()['upload-metadata'] ?? '').split(',')) {
        const [k, v] = pair.split(' ')
        created[k] = Buffer.from(v ?? '', 'base64').toString()
      }
      received = Number(req.headers()['content-length'] ?? 0)
      return route.fulfill({ status: 201, headers: { ...cors, Location: 'https://mock.supabase.co/storage/v1/upload/resumable/pkg', 'Upload-Offset': String(received) } })
    }
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { ...cors, 'Upload-Offset': String(received), 'Upload-Length': String(8 * 1024 * 1024) } })
    received = Number(req.headers()['upload-offset']) + (req.postDataBuffer()?.length ?? 0)
    return route.fulfill({ status: 204, headers: { ...cors, 'Upload-Offset': String(received) } })
  })
  await page.goto('/admin?tab=packages')
  await page.getByRole('button', { name: /^עולם הדינוזאורים/ }).first().click()
  await page.locator('button:has(span.h-16.w-16)').first().click()
  const card = page.locator('div', { has: page.getByRole('heading', { name: 'תמונות וסרטונים של עיצוב החבילה' }) }).last()
  await expect(card.getByText('תמונה או סרטון ראשי')).toBeVisible()
  await card.locator('[data-media-file]').first().setInputFiles({ name: 'room-tour.MOV', mimeType: '', buffer: Buffer.alloc(8 * 1024 * 1024) })
  await expect(card.locator('[data-media-preview="video"]').first()).toBeAttached({ timeout: 30000 })
  expect(received).toBe(8 * 1024 * 1024)
  expect(created).toMatchObject({ bucketName: 'package-images', contentType: 'video/quicktime' })
  expect(created.objectName).toMatch(/^package-gallery\/.+\.mov$/)
  await expect(card.locator('input[dir="ltr"]').first()).toHaveValue(/package-gallery\/.+\.mov$/)
})

test('help bot: Petite Assistant opens from the round button, answers with site links, and fills a phone screen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
  let sent: { messages: { role: string; text: string }[]; page: string } | null = null
  await page.route('**/api/help/chat', async (route) => {
    sent = route.request().postDataJSON()
    await route.fulfill({ json: { reply: 'החבילה ששילמתם עליה נמצאת ב[אזור האישי](/account). לשאלות: studio@petite-dreams.com\n[שליחת מייל לסטודיו](mailto:studio@petite-dreams.com)' } })
  })
  await page.goto('/faq')
  await page.locator('[data-help-open-header]').click()
  const panel = page.getByRole('dialog', { name: 'Petite Assistant' })
  await expect(panel).toBeVisible()
  await expect(panel.locator('[data-help-message="assistant"]').first()).toContainText('חבילות העיצוב, המתנות והאזור האישי')
  await expect(panel.locator('[data-help-suggestions] button')).toHaveCount(4)
  await panel.getByRole('textbox').fill('איפה החבילה שלי?')
  await panel.getByRole('button',{name:'שליחה'}).click()
  await expect(panel.getByRole('link', { name: 'אזור האישי' })).toHaveAttribute('href', '/account')
  await expect(panel.getByRole('link', { name: 'studio@petite-dreams.com' })).toHaveAttribute('href', 'mailto:studio@petite-dreams.com')
  await expect(panel.locator('[data-help-email]')).toHaveAttribute('href', 'mailto:studio@petite-dreams.com')
  await expect(panel.locator('[data-help-email]')).toContainText('שליחת מייל לסטודיו')
  expect(sent!.page).toBe('/faq')
  expect(sent!.messages).toEqual([{ role: 'user', text: 'איפה החבילה שלי?' }])
  const box = await panel.boundingBox()
  expect(box!.x).toBe(0)
  expect(box!.width).toBe(390)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await panel.getByRole('textbox', { name: 'הודעה ל-Petite Assistant' }).fill('תודה')
  await panel.getByRole('button', { name: 'שליחה' }).click()
  await expect.poll(() => sent!.messages.length).toBe(3)
  await page.screenshot({ path: '/tmp/claude-0/-home-user/192f08c0-1a59-51a7-9b6f-8aab1e2d3e9b/scratchpad/help-mobile.png' })
  await panel.getByRole('button', { name: 'סגירה' }).click()
  await expect(panel).toBeHidden()
  // On a phone the chat opens from the header; no floating button covers the page.
  await expect(page.locator('[data-help-open-header]')).toBeVisible()
  await expect(page.locator('[data-help-open]')).toBeHidden()
})

test('help bot: a server error is shown in the chat instead of an answer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
  await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/help/chat', (r) => r.fulfill({ status: 429, json: { error: 'שלחתם הרבה הודעות ברצף. נסו שוב בעוד כמה דקות' } }))
  await page.goto('/')
  await page.getByRole('button', { name: /Petite Assistant/ }).click()
  await page.getByRole('textbox', { name: 'הודעה ל-Petite Assistant' }).fill('שלום')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-help-error]')).toHaveText('שלחתם הרבה הודעות ברצף. נסו שוב בעוד כמה דקות')
  await page.setViewportSize({ width: 1280, height: 800 })
  const box = await page.locator('[data-help-panel]').boundingBox()
  expect(box!.width).toBe(380)
})

test('teaser locks the exact selection before moving to checkout, token stays out of URL', async ({page})=>{
  await signIn(page)
  const frozen: {rooms?:{packageId:string;wallDesignOption:string}[]}={}
  await page.route('**/api/checkout/freeze',async route=>{
    Object.assign(frozen,route.request().postDataJSON())
    await route.fulfill({json:{token:'sealed-preview-test'}})
  })
  await page.route('**/api/checkout/quote',route=>route.fulfill({json:{total:540,lines:[{listPrice:540,price:540,discountAmount:0}],subtotal:540,discountTotal:0,roomPrice:540}}))
  const rooms=[{children:[{name:'ארד',gender:'boy',age:4}],designGender:'boy',ageChoice:null,theme:'דינוזאורים',colorPreference:'חמים טבעיים',wallDesignOption:'paint'}]
  await page.goto('/preview/recommended?rooms='+encodeURIComponent(JSON.stringify(rooms)))
  const purchase=page.getByRole('button',{name:/לרכישת חבילת העיצוב/})
  await expect(purchase).toBeEnabled()
  expect(frozen.rooms).toHaveLength(1)
  expect(frozen.rooms![0].wallDesignOption).toBe('paint')
  await purchase.click()
  await expect(page).toHaveURL(/\/checkout\/.+previewLock=/)
  expect(page.url()).toContain('/checkout/'+frozen.rooms![0].packageId)
  expect(page.url()).not.toContain('sealed-preview-test')
  const lockId=new URL(page.url()).searchParams.get('previewLock')
  expect(await page.evaluate(id=>JSON.parse(sessionStorage.getItem('pd-preview-lock:'+id)||'{}').token,lockId)).toBe('sealed-preview-test')
})


test('admin customer teaser preview works explicitly and prevents purchases', async ({page})=>{
  await signIn(page,{is_admin:true})
  await page.route('**/api/checkout/quote', (r) => r.fulfill({ json: { total: 540, base: 540, lines: [] } }))
  const rooms=[{children:[{name:'תצוגה',gender:'boy',age:4}],designGender:'boy',ageChoice:null,theme:'דינוזאורים',colorPreference:'חמים טבעיים',wallDesignOption:'paint'}]
  const params='rooms='+encodeURIComponent(JSON.stringify(rooms))
  await page.goto('/preview/recommended?preview=1&'+params)
  await expect(page.locator('[data-screen="v11-s06"]')).toBeVisible()
  await expect(page.getByRole('button',{name:'תצוגת מנהל — ללא רכישה'})).toBeDisabled()
  await page.goto('/preview/recommended?'+params)
  await expect(page).toHaveURL(/\/admin$/)
})

test('My Room Story: from the personal area into the room, before/after upload, Room Reveal slider, consent per pair', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-warm-natural'
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', roomId: '77777777-7777-4777-8777-777777777777', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] }],
  })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const uploads: string[] = []
  const saved: unknown[] = []
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] })
    saved.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: [] })
  })
  await page.route('https://mock.supabase.co/storage/v1/object/**', (route) => {
    const url = route.request().url()
    if (url.includes('/object/sign/') && route.request().method() === 'POST') {
      const { paths } = route.request().postDataJSON() as { paths: string[] }
      return route.fulfill({ json: paths.map((path) => ({ path, signedURL: `/object/sign/room-story/${path}?token=t`, error: null })) })
    }
    if (url.includes('/object/sign/')) return route.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'Access-Control-Allow-Origin': '*' } })
    if (route.request().method() === 'POST') {
      uploads.push(url)
      return route.fulfill({ json: { Key: 'room-story/x' } })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto('/account')
  const module = page.locator('[data-story-dashboard]')
  await expect(module.getByText('כל הפרטים שעושים את החדר')).toBeVisible()
  await expect(module.getByText('לאיזה חדר תרצו להיכנס?')).toBeVisible()
  await module.getByRole('button', { name: /החדר של יהלי/ }).click()
  // QA-09: the Story is its own depth screen, the same one from every entry (dashboard, package, refresh, back).
  const storyUrl = /\/room-story\/77777777-7777-4777-8777-777777777777$/
  await expect(page).toHaveURL(storyUrl)
  const story = page.locator('[data-room-story]')
  await expect(story.getByRole('heading', { name: 'My Room Story' })).toBeVisible()
  await expect(page.locator('[data-story-entry]')).toHaveCount(0)
  // The timeline opens with the designs really bought for this room; without saved choices the box leads to where they are made.
  await expect(story.locator('[data-story-design]')).toHaveCount(1)
  await expect(story.locator('[data-story-design=active]')).toContainText('העיצוב הראשון')
  await expect(story.locator('[data-story-design=active]')).toContainText('Dinosaurs · גיל 4')
  await expect(story.locator('[data-story-choices]')).toContainText('עוד לא סימנתם פריטים')
  await page.reload()
  await expect(story.getByRole('heading', { name: 'My Room Story' })).toBeVisible()
  await page.locator('[data-story-back]').click()
  await expect(page).toHaveURL(/\/account$/)
  // Links from before the story had its own address still lead to it.
  await page.goto(`/package/${packageId}?view=story`)
  await expect(page).toHaveURL(storyUrl)
  await page.goto(`/package/${packageId}`)
  await expect(page.locator('[data-story-entry]').getByRole('button', { name: 'לסיפור של החדר ←' })).toBeVisible()
  await page.locator('[data-open-story]').click()
  await expect(page).toHaveURL(storyUrl)
  await page.goBack()
  await expect(page.locator('[data-story-entry]')).toBeVisible()
  await page.goForward()

  // Consent cannot be given before a saved pair; it is never pre-checked.
  await expect(story.locator('[data-story-consent]')).toBeDisabled()
  await story.getByLabel('העלאת תמונת לפני').setInputFiles({ name: 'before.png', mimeType: 'image/png', buffer: png })
  await story.getByLabel('העלאת תמונת אחרי').setInputFiles({ name: 'after.png', mimeType: 'image/png', buffer: png })
  await expect.poll(() => uploads.length).toBe(2)
  expect(uploads.every((u) => u.includes('/object/room-story/user-1/') || u.includes('/object/room-story/'))).toBe(true)

  // The live preview: a slider that moves with the keyboard as well as drag.
  const slider = story.getByRole('slider', { name: 'השוואת לפני ואחרי' })
  await expect(slider).toHaveAttribute('aria-valuenow', '50')
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuenow', '54')
  await expect(story.getByText('אותו חדר. עולם חדש.')).toBeVisible()

  await story.getByRole('button', { name: 'שמירת הזיכרונות' }).click()
  await expect(story.getByText('הזיכרונות נשמרו בסיפור של החדר.')).toBeVisible()
  const event = story.locator('[data-story-event="reveal"]')
  await expect(event.getByRole('heading', { name: 'Room Reveal' })).toBeVisible()
  // A saved photo can be replaced: the new file takes its place and the pair stays whole.
  const oldPath = JSON.stringify(saved.at(-1)).match(/"after":\{"path":"([^"]+)"/)![1]
  await event.getByLabel('החלפת תמונת אחרי').setInputFiles({ name: 'better.png', mimeType: 'image/png', buffer: png })
  await expect.poll(() => uploads.length).toBe(3)
  await expect.poll(() => JSON.stringify(saved.at(-1)).includes(oldPath)).toBe(false)
  await event.getByRole('button', { name: 'להצגת השינוי ←' }).click()
  await expect(event.getByRole('slider')).toBeVisible()

  const consent = story.locator('[data-story-consent]')
  await expect(consent).toBeEnabled()
  await expect(consent).not.toBeChecked()
  await consent.check()
  await expect(story.getByText(/ההסכמה נשמרה ב־/)).toBeVisible()
  await expect
    .poll(() => JSON.stringify(saved.at(-1)))
    .toMatch(/"kind":"story".*"consents":\[\{"revealId":"[^"]+","photos":\["[^"]+","[^"]+"\],"version":"story-share-v1"/)

  // QA 22.12: the album downloads as a real PDF file.
  const download = page.waitForEvent('download')
  await story.locator('[data-story-pdf]').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.pdf$/)
  const head = (await import('node:fs')).readFileSync(await file.path()).subarray(0, 5).toString()
  expect(head).toBe('%PDF-')
  await expect(story.locator('[data-story-pdf-ready]')).toBeVisible()

  // QA 22.12: an X on each saved photo, with a confirmation; the other photo and the event stay, an upload area returns.
  const dialogs: string[] = []
  page.on('dialog', (d) => {
    dialogs.push(d.message())
    void d.accept()
  })
  await event.getByRole('button', { name: 'סגירת ההשוואה' }).click()
  await event.getByRole('button', { name: 'הסרת תמונת אחרי' }).click()
  expect(dialogs[0]).toContain('למחוק את תמונת האחרי')
  await expect(event.getByLabel('העלאת תמונת אחרי')).toBeVisible()
  await expect(event.getByRole('img', { name: 'תמונת החדר לפני' })).toBeVisible()
  await expect(event.getByRole('button', { name: 'להצגת השינוי ←' })).toHaveCount(0)
  // The consent covered the old pair; it does not carry over to a new photo by itself.
  await event.getByLabel('העלאת תמונת אחרי').setInputFiles({ name: 'after2.png', mimeType: 'image/png', buffer: png })
  await expect(event.getByRole('button', { name: 'להצגת השינוי ←' })).toBeVisible()
  await expect(story.locator('[data-story-consent]')).not.toBeChecked()
  await expect(story.getByText('התמונות הוחלפו. כדי לשתף את הזוג החדש יש לאשר מחדש.')).toBeVisible()
  // Unsaved photos: the X removes them without asking.
  await story.getByLabel('העלאת תמונת לפני').first().setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png })
  await story.locator('.story-pair').last().getByRole('button', { name: 'הסרת תמונת לפני' }).click()
  expect(dialogs).toHaveLength(1)
})

test('Mobile 390px: no horizontal overflow on the personal area, room page, notes, shopping list, grow, gift and about', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-warm-natural'
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, {
    purchased_packages: [packageId],
    children: [
      { name: 'יהלי', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', roomId: '77777777-7777-4777-8777-777777777777', roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy' }] },
    ],
  })
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => route.fulfill({ json: [] }))
  const offenders = async (label: string) => {
    await page.waitForTimeout(400)
    const found = await page.evaluate(() => {
      const w = document.documentElement.clientWidth
      const out: string[] = []
      if (document.documentElement.scrollWidth > w + 1) out.push(`page scrollWidth ${document.documentElement.scrollWidth} > ${w}`)
      for (const el of Array.from(document.querySelectorAll('body *'))) {
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const st = getComputedStyle(el)
        if (st.position === 'fixed' || st.visibility === 'hidden') continue
        let p: Element | null = el.parentElement, clipped = false
        while (p && p !== document.body) {
          const ps = getComputedStyle(p)
          if (/(hidden|auto|scroll|clip)/.test(ps.overflowX)) { const pr = p.getBoundingClientRect(); if (pr.right <= w + 1 && pr.left >= -1) { clipped = true; break } }
          p = p.parentElement
        }
        if (clipped) continue
        if (r.right > w + 1 || r.left < -1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} [${Math.round(r.left)}..${Math.round(r.right)}] ${(el.textContent || '').trim().slice(0, 30)}`)
      }
      return out.slice(0, 12)
    })
    return found.map((f) => `${label}: ${f}`)
  }
  const problems: string[] = []
  await page.goto('/account')
  await expect(page.getByText('MY ROOMS')).toBeVisible()
  problems.push(...(await offenders('account')))
  await page.goto(`/package/${packageId}`)
  await expect(page.locator('#shopping-area')).toBeVisible()
  problems.push(...(await offenders('package')))
  for (const view of ['shopping', 'budget']) {
    await page.goto(`/package/${packageId}?view=${view}`)
    await page.waitForLoadState('networkidle')
    problems.push(...(await offenders(`package ${view}`)))
  }
  await page.goto(`/package/${packageId}`)
  await expect(page.locator('#shopping-area')).toBeVisible()
  // Real notes often hold a pasted link or a long name with no spaces.
  const notes = page.locator('section.notes').first()
  if (await notes.count()) {
    const field = notes.locator('input, textarea').first()
    await field.fill('https://www.example-shop.co.il/products/very-long-product-name-without-any-spaces-1234567890')
    await field.blur()
    problems.push(...(await offenders('package notes')))
  }
  for (const path of ['/account/grow', '/account/rooms', '/gift', '/about']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    problems.push(...(await offenders(path)))
  }
  expect(problems, problems.join('\n')).toEqual([])
})

test('My Family V13: rooms, composition through the target room, room removal, add a room for a child from a shared room', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const dino = 'dinosaurs-boy-3-5-warm-natural'
  const r1 = '11111111-1111-4111-8111-111111111111'
  const r2 = '22222222-2222-4222-8222-222222222222'
  const bought = new Date(Date.now() - 3 * 365 * 24 * 3600 * 1000).toISOString()
  await signIn(page, {
    purchased_packages: [dino],
    children: [
      { name: 'ארד', age: 4, packageId: dino, purchaseDate: bought, gender: 'boy', theme: 'דינוזאורים', roomId: r1, roomChildren: [{ name: 'ארד', age: 4, gender: 'boy', birthDate: '2019-05-01' }] },
      { name: 'אייר', age: 3, packageId: dino, purchaseDate: new Date().toISOString(), gender: 'girl', theme: 'דינוזאורים', roomId: r2, roomChildren: [{ name: 'אייר', age: 3, gender: 'girl', birthDate: '2023-04-01' }] },
    ],
  })
  const posts: { url: string; body: unknown }[] = []
  await page.route('**/api/rooms/**', (route) => {
    posts.push({ url: route.request().url(), body: route.request().postDataJSON() })
    return route.fulfill({ json: { ok: true } })
  })

  // The old wizard address leads to My Family.
  await page.goto('/account/rooms')
  await expect(page).toHaveURL(/\/account\/family/)
  await expect(page.getByRole('heading', { name: 'ניהול חדרי הילדים' })).toBeVisible()
  await expect(page.locator('[data-family-next]')).toContainText('10%')
  await expect(page.locator('[data-family-next]')).toContainText('הנחה לחידוש חדר קיים')
  const ard = page.locator('[data-family-room="' + r1 + '"]')
  await expect(ard.getByRole('heading', { name: 'החדר של ארד' })).toBeVisible()
  await expect(ard).toContainText('נבחרה כשהיה בן')
  await expect(ard.getByRole('button', { name: 'עדכון העיצוב' })).toBeVisible()
  await expect(ard.getByRole('button', { name: 'הסרת חדר' })).toBeVisible()
  await expect(page.locator('[data-family-another]')).toContainText('5% הנחה לחברי המועדון')

  // Composition by the target room: add אייר to ארד's room; her room empties and is asked about.
  await ard.getByRole('button', { name: 'עדכון הרכב החדר' }).click()
  const compose = page.locator('[data-family-compose]')
  await expect(compose.getByText('ילדים בחדר כעת')).toBeVisible()
  await expect(compose.getByRole('button', { name: 'הסרת שיוך' })).toHaveCount(0)
  await compose.getByText(/אייר · בת/).click()
  await expect(compose.locator('[data-family-summary]')).toContainText('החדר של ארד ואייר')
  await expect(compose.locator('[data-family-summary]')).toContainText('החדר של אייר יתפנה')
  await expect(compose.locator('[data-family-vacated]')).toContainText('מה תרצו לעשות בחדר שהתפנה?')
  await compose.locator('[data-family-save]').click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0].url).toContain('/api/rooms/' + r1 + '/composition')
  expect((posts[0].body as { children: { name: string }[] }).children.map((c) => c.name)).toEqual(['ארד', 'אייר'])
  await expect(page.locator('[data-family-after]')).toBeVisible()

  // A new child needs a birth date; the age is derived from it.
  await page.goto('/account/family?view=compose&room=' + r2)
  await page.getByRole('button', { name: /הוספת ילד חדש/ }).click()
  await page.getByLabel('שם פרטי *').fill('נועה')
  await expect(page.locator('[data-family-new-child]').getByRole('button', { name: /להמשך/ })).toBeDisabled()
  await page.getByLabel('תאריך לידה *').fill('18/10/2022')
  await expect(page.locator('[data-draft-age]')).toContainText('גיל נוכחי: 4')
  await page.locator('[data-family-new-child]').getByRole('button', { name: /להמשך/ }).click()
  await expect(page.locator('[data-family-compose]')).toContainText('ילד חדש במשפחה')

  // Removing a room: its child joins another room or stays without a room; nothing is deleted.
  await page.goto('/account/family?view=remove&room=' + r2)
  const remove = page.locator('[data-family-remove]')
  await expect(remove.getByText('לצרף לחדר של ארד')).toBeVisible()
  await expect(remove.locator('[data-family-summary]')).toContainText('יישמרו בארכיון וב־My Room Story')
  await remove.getByText('לצרף לחדר של ארד').click()
  await remove.locator('[data-family-remove-confirm]').click()
  await expect.poll(() => posts.length).toBe(2)
  expect(posts[1].url).toContain('/api/rooms/' + r2 + '/remove')
  expect(posts[1].body).toEqual({ moveTo: r1 })

  // Add a room: one question, a real choice; then the questionnaire already knows the child.
  await page.goto('/account/family?view=add')
  const add = page.locator('[data-family-add]')
  await expect(add.getByRole('heading', { name: 'למי מעצבים את החדר הנוסף?' })).toBeVisible()
  await expect(add.locator('[data-family-add-continue]')).toBeDisabled()
  await add.getByText('ילד חדש במשפחה').click()
  await page.getByLabel('שם פרטי *').fill('נועה')
  await page.getByLabel('תאריך לידה *').fill('18/10/2022')
  await page.getByRole('button', { name: /להמשך/ }).click()
  await add.locator('[data-family-add-continue]').click()
  await expect(page).toHaveURL(/\/questionnaire\?new=1&kids=/)
  await expect(page.locator('input[value="נועה"]').first()).toBeVisible()
})

test('gift voucher: bought without an account (only the buyer email is needed), no login step', async ({ page }) => {
  await page.route('**/api/vouchers/prices', (route) =>
    route.fulfill({ json: { maxPackages: 5, prices: { 1: 540, 2: 999, 3: 1458, 4: 1917, 5: 2376 } } }),
  )
  let body: Record<string, unknown> | null = null
  await page.route('**/api/vouchers', async (route) => {
    body = route.request().postDataJSON()
    await route.fulfill({
      status: 201,
      json: {
        orderNumber: 1043,
        delivery: { emailed: true, buyerEmailed: true, recipientEmailed: true },
        voucher: {
          id: '0b6a8c1e-2f3d-4a5b-8c7d-9e0f1a2b3c4d',
          code: 'PD-GUEST001',
          packagesCount: 1,
          recipientNames: 'נועה',
          recipientEmail: 'noa@example.com',
          recipientPhone: '',
          giverName: 'דודה רותי',
          personalMessage: '',
          deliveryMethod: 'email',
          status: 'sent',
          redeemUrl: 'https://www.petite-dreams.com/gift/redeem/PD-GUEST001',
          shareUrl: 'https://www.petite-dreams.com/api/g/PD-GUEST001',
          whatsappText: 'PD-GUEST001',
        },
      },
    })
  })
  await page.goto('/gift')
  await page.getByLabel('שם או שמות מקבלי המתנה').fill('נועה')
  await page.getByLabel('שם מעניקי המתנה').fill('דודה רותי')
  await page.locator('#gift-recipient-email, input[type="email"]').first().fill('noa@example.com')
  // No account: the buyer email is required (that's where the confirmation goes), and there is no login step.
  await expect(page.getByRole('button', { name: 'התחברות והמשך לתשלום' })).toHaveCount(0)
  await page.getByRole('button', { name: 'המשך לתשלום' }).click()
  await expect(page.getByText('יש למלא את כתובת המייל של הרוכש לאישור ההזמנה')).toBeVisible()
  await page.getByLabel('כתובת המייל של הרוכש').fill('ruti@example.com')
  await page.getByRole('button', { name: 'המשך לתשלום' }).click()
  await expect(page).toHaveURL(/\/gift/)
  await expect(page.getByRole('heading', { name: 'פרטי התשלום' })).toBeVisible()
  await page.getByRole('button', { name: /המשך לסיכום ההזמנה/ }).click()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: 'לתשלום ואישור ההזמנה' }).click()
  await expect.poll(() => body).not.toBeNull()
  expect(body).toMatchObject({ buyerEmail: 'ruti@example.com', recipientEmail: 'noa@example.com', giverName: 'דודה רותי' })
  await expect(page.getByRole('heading', { name: 'המתנה שלכם בדרך!' })).toBeVisible()
})

test('palette step: every scale shows six shades (3×2) and a six-colour strip; switching scales moves nothing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    if (sessionStorage.getItem('pd_questionnaire_progress')) return
    sessionStorage.setItem(
      'pd_questionnaire_progress',
      JSON.stringify({
        rooms: [{ children: [{ name: 'אייר', gender: 'boy', age: 4 }], designGender: 'boy', ageChoice: { type: 'child', childIndex: 0 }, theme: 'דינוזאורים', colorPreference: '', wallDesignOption: 'paint' }],
        stepIndex: 99,
        savedAt: Date.now(),
      }),
    )
  })
  await page.goto('/questionnaire')
  const tabs = page.locator('.palette-tab')
  await expect(tabs).toHaveCount(4)
  let first: { tabs: number; show: number; next: number } | null = null
  for (let i = 0; i < 4; i += 1) {
    await tabs.nth(i).click()
    await expect(page.locator('.palette-swatch')).toHaveCount(6)
    await expect(tabs.nth(i).locator('.strip span')).toHaveCount(6)
    const swatches = await page.locator('.palette-swatch i').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
    expect(new Set(swatches).size).toBe(2) // two rows of three
    const now = await page.evaluate(() => {
      const r = document.querySelector('.palette-tabs')!.getBoundingClientRect()
      const show = document.querySelector('.palette-show')!.getBoundingClientRect()
      // Relative to the palette display (the header may tuck away on scroll): the choices never move inside the screen.
      const next = document.querySelector('.v11-s05 button.primary, .v11-s05 [data-next], .v11-s05 .nav button:last-child')?.getBoundingClientRect()
      return { tabs: Math.round(r.top - show.top), show: Math.round(show.height), next: next ? Math.round(next.top - show.top) : -1 }
    })
    if (!first) first = now
    expect(now).toEqual(first)
  }
  // Renamed shade (24.12): "כותנה טבעית | Natural Cotton" instead of "שמנת".
  await tabs.filter({ hasText: 'אפורים' }).click()
  await expect(page.locator('.palette-swatch').filter({ hasText: 'כותנה טבעית' })).toContainText('Natural Cotton')
  await expect(page.locator('.palette-swatch').filter({ hasText: 'אפור חם' })).toContainText('Warm Gray')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  if (process.env.PALETTE_SHOT) await page.screenshot({ path: process.env.PALETTE_SHOT, fullPage: true })
})

test('QA-02: room cards in a pair are equal, the brown buttons share one line (3 children, long names)', async ({ page }) => {
  const a = 'dinosaurs-boy-3-5-warm-natural'
  const b = 'dinosaurs-boy-3-5-fresh-greens'
  await page.setViewportSize({ width: 390, height: 844 })
  const now = new Date().toISOString()
  await signIn(page, {
    purchased_packages: [a, b],
    children: [
      { name: 'אביגיל-מאיה', age: 4, packageId: a, purchaseDate: now, gender: 'girl', theme: 'דינוזאורים', roomId: '71111111-7777-4777-8777-777777777777', roomChildren: [{ name: 'אביגיל-מאיה', age: 4, gender: 'girl' }, { name: 'יהונתן-אליעזר', age: 4, gender: 'boy' }, { name: 'נועם', age: 5, gender: 'boy' }] },
      { name: 'טל', age: 4, packageId: b, purchaseDate: now, gender: 'boy', theme: 'דינוזאורים', roomId: '72222222-7777-4777-8777-777777777777', roomChildren: [{ name: 'טל', age: 4, gender: 'boy' }] },
    ],
  })
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => route.fulfill({ json: [] }))
  await page.goto('/account')
  const cards = page.locator('[data-room-card]')
  await expect(cards).toHaveCount(2)
  const buttons = await cards.evaluateAll((els) => els.map((el) => Math.round(el.querySelector('.cta')!.getBoundingClientRect().top)))
  expect(Math.abs(buttons[0] - buttons[1])).toBeLessThanOrEqual(1)
  const heights = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)))
  expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
  if (process.env.CARDS_SHOT) await cards.first().locator('xpath=..').screenshot({ path: process.env.CARDS_SHOT })
})

test('QA-03: a redesign can still add another room (15% shown) after skipping the known children', async ({ page }) => {
  const roomId = '55555555-5555-4555-8555-555555555555'
  await signIn(page, {
    purchased_packages: ['dinosaurs-boy-3-5-warm-natural'],
    children: [{ name: 'יהלי', age: 4, packageId: 'dinosaurs-boy-3-5-warm-natural', purchaseDate: new Date().toISOString(), gender: 'boy', roomId, roomChildren: [{ name: 'יהלי', age: 4, gender: 'boy', birthDate: `${new Date().getFullYear() - 6}-01-01` }] }],
  })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.goto(`/questionnaire?roomId=${roomId}`)
  // Age follows the birth date (6), not the stored age at purchase.
  await expect(page.locator('[data-known-kids]')).toContainText('יהלי · בן 6')
  await page.getByRole('button', { name: 'הוספת חדר נוסף להזמנה' }).click()
  await expect(page.locator('[data-sibling-banner]')).toContainText('15%')
})

test('Shopping V5: the list (3 groups, tabs, bought), bulk links, a broken link report and the budget (1,265 / 1,075 / 1,040 / 1,329)', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-calming-blues'
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'ארד', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'paint', roomId: '68686868-6666-4666-8666-666666666666', roomChildren: [{ name: 'ארד', age: 4, gender: 'boy' }] }],
  })
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => route.fulfill({ json: [] }))
  const it = (id: string, name: string, price: number | '', supplier = 'AliExpress') => ({ id, name, price, supplier, link: `https://shop.example/${id}`, image: '' })
  // The approved example (illustrative prices only): essentials 855, finishing 410, furniture 289 + 249 + one without a price.
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'theme-products:boy:3-5:dinosaurs',
          data: {
            products: {
              version: 1,
              master: {
                base: [it('paint', 'צבע לקירות', 145, 'נירלט'), it('posters', 'סט איורי דינוזאורים', 80), it('frames', 'מסגרות אלון', 150, 'IKEA'), it('stickers', 'מדבקות עקבות', 45), it('rug', 'שטיח יוטה עגול', 190), it('lamp', 'אהיל ראטן טבעי', 125), it('shelves', 'מדפי אלון צפים', 120, 'IKEA')],
                magic: [it('c1', 'כרית בוטנית', 40), it('c2', 'כרית ירוק מרווה', 35), it('c3', 'כרית ברונטוזאורוס', 55), it('night', 'מנורת לילה', 50), it('b1', 'סלסלת קש', 65), it('b2', 'סלסלות קש', 90), it('rainbow', 'קשתות עץ', 45), it('plant', 'צמח מלאכותי', 30)],
                furniture: [it('pouf', 'פוף ישיבה לילדים', 289, 'Milega'), it('side', 'שידת צד מעץ', 249, 'IKEA'), it('kallax', 'כוורת אחסון', '', 'IKEA')],
              },
              layers: {},
              wallItems: {},
            },
          },
        },
      ],
    }),
  )
  let reports = 0
  await page.route('**/api/rooms/product-report', (route) => {
    reports += 1
    return route.fulfill({ json: { ok: true, duplicate: reports > 1 } })
  })
  await page.goto(`/package/${packageId}`)
  await page.getByText('לרשימת הקניות המלאה').click()
  const list = page.locator('[data-shopping-depth]')
  await expect(list.getByRole('heading', { name: 'רשימת הקניות שלי' })).toBeVisible()
  await expect(list).toContainText('החדר של ארד')
  // No price on the shopping rows; "לרכישה בחנות" per row.
  await expect(list.locator('[data-shop-row]').first()).not.toContainText('₪')
  await expect(list.getByRole('link', { name: 'לרכישה בחנות ←' })).toHaveCount(18)
  const allRows = await list.locator('[data-shop-row]').count()
  await list.getByLabel('סימון שטיח יוטה עגול כנרכש').check()
  await list.getByRole('tab', { name: 'נרכשו', exact: true }).click()
  await expect(list.locator('[data-shop-row]')).toHaveCount(1)
  await list.getByRole('tab', { name: 'טרם נרכשו' }).click()
  await expect(list.locator('[data-shop-row]')).toHaveCount(allRows - 1)
  await list.getByRole('tab', { name: 'כל הפריטים' }).click()

  // Bulk links: by supplier, never automatic; the same links as a list as well.
  await list.getByRole('button', { name: 'פתיחת קישורים מרוכזת' }).click()
  const bulk = page.locator('[data-bulk-links]')
  await bulk.getByText('בחירת ספקים').click()
  await bulk.locator('label', { hasText: 'Milega' }).getByRole('checkbox').check()
  await expect(bulk.getByRole('button', { name: 'פתיחת הקישורים שנבחרו (1)' })).toBeVisible()
  await page.context().route('https://shop.example/**', (route) => route.fulfill({ body: 'ok' }))
  await bulk.getByRole('button', { name: /פתיחת הקישורים שנבחרו/ }).click()
  await expect(bulk.locator('[data-link-list] a')).toHaveCount(1)
  await bulk.getByRole('button', { name: 'חזרה לרשימת הקניות →' }).click()

  // A link that does not work: no backup → report once (the button locks), save the image with the search help.
  await list.getByRole('button', { name: 'אהיל ראטן טבעי' }).click()
  const details = page.locator('[data-product-details]')
  await details.getByRole('button', { name: 'הקישור לא עובד' }).click()
  await expect(details.getByText('המערכת מנסה לאתר קישור חלופי למוצר.')).toBeVisible()
  await expect(details.getByRole('heading', { name: 'לא הצלחנו לאתר קישור חלופי' })).toBeVisible()
  await details.getByRole('button', { name: 'עדכון הסטודיו' }).click()
  await expect(details.getByRole('button', { name: 'הסטודיו עודכן ✓' })).toBeDisabled()
  expect(reports).toBe(1)
  await details.getByRole('button', { name: 'חזרה לרשימת הקניות →' }).click()

  // The budget: essentials and finishing chosen by default, furniture not.
  await list.getByRole('button', { name: /התקציב שלי/ }).click()
  const budget = page.locator('[data-budget-depth]')
  const total = budget.locator('[data-budget-total]')
  await expect(total).toHaveText('1,265 ₪')
  await budget.locator('[data-budget-group="essentials"]').getByRole('button', { name: /בחירת פריטים/ }).click()
  await budget.getByLabel('בחירה לתקציב: שטיח יוטה עגול').uncheck()
  await expect(total).toHaveText('1,075 ₪')
  await expect(budget.getByLabel('כל הפריטים: עיקרי העיצוב')).toHaveAttribute('data-state', 'some')
  await budget.locator('[data-budget-group="finishing"]').getByRole('button', { name: /בחירת פריטים/ }).click()
  await budget.getByLabel('בחירה לתקציב: כרית ירוק מרווה').uncheck()
  await expect(total).toHaveText('1,040 ₪')
  await budget.locator('[data-budget-group="furniture"]').getByRole('button', { name: /בחירת פריטים/ }).click()
  await budget.getByLabel('בחירה לתקציב: פוף ישיבה לילדים').check()
  await expect(total).toHaveText('1,329 ₪')
  await expect(budget.getByText('טרם נקבע מחיר')).toBeVisible()
  await budget.getByRole('button', { name: 'שמירת הבחירות שלי' }).click()
  await expect(budget.getByRole('button', { name: 'הבחירות נשמרו ✓' })).toBeVisible()
  // Budget choices do not change the purchase marks, and the rug stays marked as bought.
  await budget.getByRole('button', { name: 'חזרה לחבילת העיצוב →' }).click()
  await page.getByText('לרשימת הקניות המלאה').click()
  await expect(page.getByLabel('סימון שטיח יוטה עגול כנרכש')).toBeChecked()
  await page.getByRole('button', { name: /התקציב שלי/ }).click()
  await expect(page.locator('[data-budget-total]')).toHaveText('1,329 ₪')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
  if (process.env.SHOP_SHOT) await page.screenshot({ path: process.env.SHOP_SHOT, fullPage: true })
})

test('Design checklist: 4 chapters, relevant tasks only, marks saved per room + package, links open the right notes tab and back', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-calming-blues'
  await page.setViewportSize({ width: 320, height: 760 })
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'ארד', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'paint', roomId: '69696969-6666-4666-8666-666666666666', roomChildren: [{ name: 'ארד', age: 4, gender: 'boy' }] }],
  })
  const saved: Record<string, unknown>[] = []
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => {
    const url = route.request().url()
    if (route.request().method() === 'GET') {
      const last = [...saved].reverse().find((row) => url.includes(`kind=eq.${(row as { kind: string }).kind}`))
      return route.fulfill({ json: last ? { payload: (last as { payload: unknown }).payload } : null })
    }
    saved.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: [] })
  })
  await page.goto(`/package/${packageId}?view=checklist`)
  const list = page.locator('[data-checklist]')
  await expect(list.getByRole('heading', { name: 'צ׳קליסט לביצוע מדויק' })).toBeVisible()
  await expect(list.locator('[data-checklist-room]')).toContainText('החדר של ארד')
  for (const t of ['תכנון והזמנות', 'מתכוננים לביצוע', 'רגע לפני שמתחילים', 'מהעיצוב למציאות']) await expect(list.getByRole('heading', { name: t })).toBeVisible()
  // A painted wall: the paint tasks show; nothing starts checked; no progress counter.
  await expect(list.locator('[data-task="paint_tools"]')).toBeVisible()
  expect(await list.getByRole('checkbox', { checked: true }).count()).toBe(0)
  await expect(list).not.toContainText('%')
  // Marking is manual, by the box or its label; the link inside a task does not mark it.
  await list.getByLabel('מדדו את הקירות, גובה התקרה, הפתחים והריהוט הקיים.').check()
  await expect.poll(() => saved.some((row) => JSON.stringify(row).includes('"measure":true') && JSON.stringify(row).includes('"checklist"'))).toBe(true)
  await list.locator('[data-link="self"]').click()
  await expect(page).toHaveURL(/notes=self/)
  await expect(page.getByRole('tab', { name: 'פתק לעצמי' })).toHaveAttribute('aria-selected', 'true')
  await page.locator('[data-back-checklist]').click()
  await expect(page.getByLabel('בדקו מועדי אספקה ותכננו את הביצוע בהתאם.')).not.toBeChecked()
  await expect(page.getByLabel('מדדו את הקירות, גובה התקרה, הפתחים והריהוט הקיים.')).toBeChecked()
  if (process.env.CL_SHOT) await page.screenshot({ path: process.env.CL_SHOT, fullPage: true })
  await page.locator('[data-checklist] [data-link="shopping"]').click()
  await expect(page.locator('[data-shopping-depth]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
})

test('THE MAIN WALL: package screen (no treatment picker) and the general guide as live text with private pictures only', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-calming-blues'
  await page.setViewportSize({ width: 360, height: 780 })
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'ארד', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'paint', roomId: '70707070-6666-4666-8666-666666666666', roomChildren: [{ name: 'ארד', age: 4, gender: 'boy' }] }],
  })
  const assetAuth: string[] = []
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
  await page.route('**/api/rooms/guide-asset/**', (route) => {
    assetAuth.push(route.request().headers()['authorization'] || '')
    return route.fulfill({ body: png, contentType: 'image/webp' })
  })
  const sections = [
    { id: 'heart', title: 'הלב העיצובי של החדר', image: 'heart', body: ['הקיר המרכזי הוא המוקד הוויזואלי של החדר.'] },
    { id: 'find', title: 'מצאו את הקיר המרכזי שלכם', plans: ['01', '02', '03', '04', '05', '06'].map((n) => ({ n, image: `plan-${n}`, title: `חלופה ${n}`, text: 'טקסט' })) },
    { id: 'treatments', title: 'שמונה דרכים להגדיר את הקיר', treatments: ['01', '02', '03', '04', '05', '06', '07', '08'].map((n) => ({ code: `W${n}`, n, title: `טיפול ${n}`, text: 'טקסט' })) },
  ]
  await page.route('**/api/rooms/guides', (route) =>
    route.fulfill({ json: { entitled: true, ageGroups: ['3-5'], guides: [], videos: [], structured: { 'main-wall': { eyebrow: 'THE MAIN WALL', title: 'הקיר המרכזי', subtitle: 'נקודת המוצא לעיצוב החדר.', sections } } } }),
  )
  await page.goto(`/package/${packageId}?view=main-wall`)
  const screen = page.locator('[data-main-wall-screen]')
  await expect(screen.getByRole('heading', { name: 'הקיר המרכזי' })).toBeVisible()
  // No treatment picker for the customer; without the studio's data nothing is invented.
  await expect(screen.getByRole('combobox')).toHaveCount(0)
  await expect(screen.locator('[data-elevation]')).toHaveCount(0)
  await screen.locator('[data-main-wall-guide-link]').click()
  await expect(page).toHaveURL(/\/guides\/main-wall$/)
  const guide = page.locator('[data-main-wall-guide]')
  await expect(guide.locator('.mw-plans li')).toHaveCount(6)
  await expect(guide.locator('.mw-treatments li')).toHaveCount(8)
  await expect(guide.getByText('הקיר המרכזי הוא המוקד הוויזואלי של החדר.')).toBeVisible()
  await expect.poll(() => assetAuth.length).toBeGreaterThan(5)
  expect(assetAuth.every((h) => h.startsWith('Bearer '))).toBe(true)
  await expect(guide.locator('img[src^="blob:"]').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /הורדה|PDF|שיתוף|הדפסה/ })).toHaveCount(0)
  const scrollBefore = await page.evaluate(() => window.scrollY)
  await guide.getByRole('button', { name: 'הגדלת הלב העיצובי של החדר' }).click()
  const zoom = page.locator('[data-guide-zoom]')
  await expect(zoom).toBeVisible()
  await zoom.getByRole('button', { name: 'הגדלה' }).click()
  const stage = zoom.locator('.guide-zoom-stage')
  const box = await stage.boundingBox()
  if (!box) throw new Error('zoom stage missing')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2 + 30)
  await page.mouse.up()
  await expect.poll(() => zoom.locator('.guide-zoom-asset').evaluate((el) => getComputedStyle(el).transform)).not.toBe('matrix(1.5, 0, 0, 1.5, 0, 0)')
  await zoom.getByRole('button', { name: 'סגירה' }).click()
  await expect(zoom).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
})

test('Gallery Inline + Main Wall elevation from the studio data: hero with zoom, video tile plays on click only, paging; live front with the studio treatment and composition', async ({ page }) => {
  const packageId = 'dinosaurs-boy-3-5-calming-blues'
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, {
    purchased_packages: [packageId],
    children: [{ name: 'ארד', age: 4, packageId, purchaseDate: new Date().toISOString(), gender: 'boy', theme: 'דינוזאורים', wallDesignOption: 'paint', roomId: '71717171-6666-4666-8666-666666666666', roomChildren: [{ name: 'ארד', age: 4, gender: 'boy' }] }],
  })
  await page.route('https://mock.supabase.co/rest/v1/room_workspace**', (route) => route.fulfill({ json: [] }))
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'theme-media:boy:3-5:dinosaurs',
          data: {
            media: {
              teasers: {},
              renders: { 'calming-blues:paint': { hero: '/studio-icon-512.png?hero', gallery: [] } },
              roomDetails: {
                'calming-blues:paint': {
                  stills: ['/studio-icon-512.png?a', '/studio-icon-512.png?b', '/studio-icon-512.png?c'],
                  video: 'https://media.example.com/test-room.mp4',
                  wallLayout: 'PD-W05',
                  composition: 'C06',
                  wallHex: '#a9b39b',
                  wallName: 'ירוק מרווה',
                  wallCode: 'TEST-1',
                },
              },
            },
          },
        },
      ],
    }),
  )
  await page.route('**/test-room.mp4', (route) => route.fulfill({ status: 200, contentType: 'video/mp4', body: '' }))
  await page.goto(`/package/${packageId}`)
  const tiles = page.locator('[data-gallery-inline]')
  await expect(tiles.locator('[data-video-tile]')).toBeVisible()
  await expect(tiles.locator('img:not([data-video-tile] img)')).toHaveCount(3)
  // Nothing plays by itself.
  expect(await page.locator('video[autoplay]').count()).toBe(0)
  await page.locator('[data-zoom-hero]').click()
  const box = page.locator('.pd-lightbox')
  await expect(box.getByText('1 / 5')).toBeVisible()
  await box.getByRole('button', { name: 'הבא' }).click()
  await expect(box.getByText('2 / 5')).toBeVisible()
  await box.press('Escape')
  await expect(box).toHaveCount(0)
  await tiles.locator('[data-video-tile]').click()
  await expect(page.locator('[data-gallery-video]')).toBeVisible()
  await page.locator('.pd-lightbox').getByRole('button', { name: 'סגירה' }).click()
  // The Main Wall front: the studio's treatment and composition, the verified shade, never a picker.
  await page.goto(`/package/${packageId}?view=main-wall`)
  const screen = page.locator('[data-main-wall-screen]')
  await expect(screen.locator('[data-treatment="W05"] h2')).toHaveText('קיר מרכזי צבוע')
  await expect(screen.locator('[data-elevation] svg')).toBeVisible()
  await expect(screen.locator('[data-elevation] svg')).toHaveAttribute('aria-label', /רוחב כולל 116 ס״מ, תחתית 130 ס״מ/)
  await screen.getByRole('button', { name: 'הגדלת פריסת הקיר' }).click()
  await expect(page.locator('[data-guide-zoom] [data-elevation] svg')).toBeVisible()
  await page.locator('[data-guide-zoom]').getByRole('button', { name: 'סגירה' }).click()
  await expect(page.locator('[data-guide-zoom]')).toHaveCount(0)
  await expect(screen.locator('[data-shade]')).toContainText('ירוק מרווה · TEST-1')
  await expect(screen.getByRole('combobox')).toHaveCount(0)
})

test('a new design for an owned room: 10% in the preview, saved details, two checkout steps, the old design kept (screens 09–13)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const roomId = '55555555-5555-4555-8555-555555555555'
  const birthDate = `${new Date().getFullYear() - 7}-01-01`
  await signIn(page, {
    purchased_packages: ['dinosaurs-boy-3-5-warm-natural'],
    children: [{ name: 'ארד', age: 4, packageId: 'dinosaurs-boy-3-5-warm-natural', theme: 'דינוזאורים', purchaseDate: '2024-06-01T00:00:00Z', gender: 'boy', roomId, roomChildren: [{ name: 'ארד', age: 4, gender: 'boy', birthDate }] }],
  })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout/contact', (route) => route.fulfill({ json: { name: 'דנה לוי', phone: '0501234123' } }))
  const quotes: { roomIds?: string[] }[] = []
  await page.route('**/api/checkout/quote', (route) => {
    quotes.push(route.request().postDataJSON())
    return route.fulfill({
      json: {
        roomPrice: 540, subtotal: 540, discountTotal: 54, total: 486, couponApplied: false, couponSavings: 0, voucherPackagesUsed: 0, coupon: null, couponError: null, voucher: null, voucherError: null,
        lines: [{ index: 0, listPrice: 540, discountType: 'upgrade', discountAmount: 54, price: 486, paidByVoucher: false }],
      },
    })
  })
  let order: Record<string, unknown> | null = null
  await page.route('**/api/checkout/orders', (route) => {
    order = route.request().postDataJSON()
    return route.fulfill({ status: 201, json: { order: { id: 'o1', orderNumber: 10482, total: 486, discountTotal: 54, voucherPackagesUsed: 0 }, items: [] } })
  })
  const rooms = [{ roomId, children: [{ name: 'ארד', gender: 'boy', age: 7 }], designGender: 'boy', ageChoice: { type: 'child', childIndex: 0 }, theme: 'מדע וחקר', colorPreference: '', wallDesignOption: 'paint' }]
  await page.goto(`/preview/recommended?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await expect(page.locator('[data-member-price]')).toContainText('10% הנחה לחידוש חדר קיים')
  await expect(page.locator('[data-monthly]')).toHaveText('₪81')
  expect(quotes.at(-1)?.roomIds).toEqual([roomId])
  await page.getByRole('button', { name: /לרכישת חבילת העיצוב/ }).click()

  // Payment is the first step; the saved details are masked and editable in place.
  await expect(page.locator('[data-checkout-steps] span')).toHaveCount(2)
  await expect(page.locator('[data-saved-contact]')).toContainText('p•••@example.com · 05•-••••123')
  await expect(page.locator('[data-renew-offer]')).toContainText('₪ 486')
  await expect(page.getByText('יש לכם קוד הטבה?')).toHaveCount(0)
  await page.getByRole('button', { name: 'לעדכון פרטים' }).click()
  await page.getByLabel('טלפון נייד').fill('123')
  await page.getByRole('button', { name: /שמירת הפרטים/ }).click()
  await expect(page.getByText(/יש להזין מספר טלפון נייד ישראלי תקין/)).toBeVisible()
  await page.getByLabel('טלפון נייד').fill('0521112233')
  await page.getByRole('button', { name: /שמירת הפרטים/ }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()

  await expect(page.locator('[data-pay-summary]')).toContainText('הנחה לחידוש חדר קיים (10%)')
  await expect(page.locator('[data-pay-summary]')).toContainText('−54 ₪')
  await expect(page.getByText('החבילה הקודמת תישמר בארכיון לאחר הרכישה.')).toBeVisible()
  await page.getByRole('checkbox').nth(0).check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: /לתשלום ואישור ההזמנה/ }).click()
  await expect(page.locator('[data-renew-done]')).toContainText('Dinosaurs נשמרה ב־Design Archive.')
  expect(order).toMatchObject({ fullName: 'דנה לוי', phone: '0521112233' })
})

test('a first purchase keeps three steps and its own success page, even once the account has a package', async ({ page }) => {
  const kids: unknown[] = []
  await signIn(page, { children: kids })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout/contact', (route) => route.fulfill({ json: { name: 'דנה לוי', phone: '0501234123' } }))
  await page.route('**/api/checkout/quote', (route) => route.fulfill({ json: { roomPrice: 540, subtotal: 540, discountTotal: 0, total: 540, couponApplied: false, couponSavings: 0, voucherPackagesUsed: 0, coupon: null, couponError: null, voucher: null, voucherError: null, lines: [{ index: 0, listPrice: 540, discountType: '', discountAmount: 0, price: 540, paidByVoucher: false }] } }))
  await page.route('**/api/checkout/orders', (route) => {
    kids.push({ name: 'נועה', age: 4, packageId: 'dinosaurs-boy-3-5-warm-natural', purchaseDate: new Date().toISOString(), gender: 'girl', roomId: '55555555-5555-4555-8555-555555555555' })
    return route.fulfill({ status: 201, json: { order: { id: 'o1', orderNumber: 1, total: 540, discountTotal: 0, voucherPackagesUsed: 0 }, items: [] } })
  })
  const rooms = [{ children: [{ name: 'נועה', gender: 'girl', age: 4 }], designGender: 'girl', ageChoice: null, theme: 'חד קרן וקשת בענן', colorPreference: '', wallDesignOption: 'paint' }]
  await page.goto(`/checkout/x?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await expect(page.locator('[data-checkout-steps] span')).toHaveCount(3)
  await page.getByLabel('שם פרטי').fill('דנה')
  await page.getByLabel('שם משפחה').fill('לוי')
  await page.getByLabel('טלפון נייד').fill('0501234567')
  await page.getByRole('button', { name: /המשך לתשלום/ }).click()
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()
  await page.getByRole('checkbox').nth(0).check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: /לתשלום ואישור ההזמנה/ }).click()
  await expect(page.getByText('איזה כיף שאתם איתנו.')).toBeVisible()
  await expect(page.locator('[data-renew-done]')).toHaveCount(0)
})

test('an additional room for a family we know: 85.50 × 6 marked as a one-time purchase, and a success page without the first welcome', async ({ page }) => {
  await signIn(page, {
    purchased_packages: ['dinosaurs-boy-3-5-warm-natural'],
    children: [{ name: 'ארד', age: 4, packageId: 'dinosaurs-boy-3-5-warm-natural', theme: 'דינוזאורים', purchaseDate: '2024-06-01T00:00:00Z', gender: 'boy', roomId: '55555555-5555-4555-8555-555555555555' }],
  })
  await page.route('**/api/events', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout/contact', (route) => route.fulfill({ json: { name: 'דנה לוי', phone: '0501234123' } }))
  await page.route('**/api/checkout/quote', (route) => route.fulfill({ json: { roomPrice: 540, subtotal: 540, discountTotal: 27, total: 513, couponApplied: false, couponSavings: 0, voucherPackagesUsed: 0, coupon: null, couponError: null, voucher: null, voucherError: null, lines: [{ index: 0, listPrice: 540, discountType: 'returning', discountAmount: 27, price: 513, paidByVoucher: false }] } }))
  await page.route('**/api/checkout/orders', (route) => route.fulfill({ status: 201, json: { order: { id: 'o1', orderNumber: 7, total: 513, discountTotal: 27, voucherPackagesUsed: 0 }, items: [] } }))
  const rooms = [{ children: [{ name: 'נועה', gender: 'girl', age: 4 }], designGender: 'girl', ageChoice: null, theme: 'חד קרן וקשת בענן', colorPreference: '', wallDesignOption: 'paint' }]
  await page.goto(`/preview/recommended?rooms=${encodeURIComponent(JSON.stringify(rooms))}`)
  await expect(page.locator('[data-monthly]')).toHaveText('₪85.50')
  await expect(page.locator('[data-one-time]')).toContainText('לא מינוי חודשי')
  await page.getByRole('button', { name: /לרכישת חבילת העיצוב/ }).click()
  await expect(page.locator('.plans')).toContainText('₪ 85.50')
  await expect(page.locator('[data-one-time]')).toBeVisible()
  await expect(page.getByText('החברות במועדון כבר כלולה אצלכם.')).toBeVisible()
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()
  await expect(page.locator('[data-pay-summary]')).toContainText('₪ 85.50')
  await page.getByRole('checkbox').nth(0).check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: /לתשלום ואישור ההזמנה/ }).click()
  await expect(page.locator('[data-member-done]')).toContainText('החדר החדש שלכם כבר כאן.')
  await expect(page.getByText('WELCOME TO')).toHaveCount(0)
})

test('Questionnaire: ages up to 18, and a teenager sees the picture of the collection that was chosen', async ({ page }) => {
  await signIn(page)
  await page.goto('/questionnaire?new=1')
  await page.getByLabel('שם ילד 1 בחדר 1').fill('תמר')
  await page.getByRole('button', { name: /^המשך/ }).click()
  await expect(page.locator('#age')).toHaveAttribute('max', '18')
  const room = { children: [{ name: 'תמר', gender: 'boy', age: 18 }], designGender: 'boy', ageChoice: null, theme: 'גיימרים', colorPreference: '', wallDesignOption: 'paint' }
  await page.goto('/preview/recommended?rooms=' + encodeURIComponent(JSON.stringify([room])))
  await expect(page.locator('[data-reveal-source=render] img')).toHaveCount(1)
})

test('Checkout: a collection without a picture shows its own cover, never an empty frame', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/checkout/quote', (r) => r.fulfill({ json: { total: 540, base: 540, lines: [] } }))
  await page.route('**/api/checkout/contact', (r) => r.fulfill({ json: { name: '', phone: '' } }))
  const room = { children: [{ name: 'נועה', gender: 'girl', age: 4 }], designGender: 'girl', ageChoice: null, theme: 'חד קרן וקשת בענן', colorPreference: '', wallDesignOption: 'paint' }
  await page.goto('/preview/recommended?rooms=' + encodeURIComponent(JSON.stringify([room])))
  await page.locator('main button.cta').last().click()
  await page.getByLabel('שם פרטי').fill('דנה')
  await page.getByLabel('שם משפחה').fill('לוי')
  await page.getByLabel('טלפון נייד').fill('0501234567')
  await page.getByRole('button', { name: /המשך לתשלום/ }).click()
  await page.getByRole('button', { name: /המשך לסיכום/ }).click()
  await expect(page.locator('[data-collection-cover]')).toContainText('Unicorns & Rainbows')
})

test('Hagar 29.12: the approved FAQ page; texts about Ella and the Masterclass appear only while they are open', async ({ page }) => {
  let live = { ella: false, masterclass: false, edit: false, corners: false }
  await page.route('**/api/help/live', (r) => r.fulfill({ json: live }))
  await page.goto('/faq')
  await expect(page.getByRole('heading', { name: 'לפני שרוכשים' })).toBeVisible()
  await expect(page.locator('main img')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'מי זאת אלה?' })).toHaveCount(0)
  live = { ...live, ella: true }
  await page.reload()
  await expect(page.getByRole('button', { name: 'מי זאת אלה?' })).toBeVisible()
  await page.getByRole('link', { name: /העיצוב מתחיל כאן/ }).last().click()
  await expect(page).toHaveURL(/\/questionnaire/)
})

test('Hagar 29.12: a returning visitor never sees the texts of the last visit before the current ones', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pd-site-texts', JSON.stringify({ 'about.intro': 'טקסט ישן' }))
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = [])
    const look = () => {
      if (document.body?.innerText.includes('טקסט ישן')) seen.push('old')
      requestAnimationFrame(look)
    }
    look()
  })
  await page.route('https://mock.supabase.co/rest/v1/app_packages**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.fulfill({ json: [{ id: 'catalog:site-texts', data: { texts: { 'about.intro': 'טקסט חדש' } } }] })
  })
  await page.goto('/about')
  await expect(page.getByText('טקסט חדש')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([])
})

test('Hagar 29.12: all the implementation guides on one page, reached from the personal area; closed content says בקרוב', async ({ page }) => {
  await signIn(page, { purchased_packages: ['dinosaurs-boy-3-5-warm-natural'] })
  await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/rooms/guides', (r) => r.fulfill({ json: { entitled: true, ageGroups: ['3-5'], guides: [], videos: [] } }))
  await page.route('**/api/rooms/benefits', (r) => r.fulfill({ json: { benefits: [] } }))
  await page.goto('/account')
  await expect(page.locator('[data-soon="masterclass"]')).toHaveText('בקרוב')
  await expect(page.locator('[data-soon="edit"]')).toHaveText('בקרוב')
  await expect(page.locator('[data-benefits-soon]')).toHaveText('בקרוב')
  await page.getByRole('button', { name: 'לכל מדריכי היישום ←' }).click()
  await expect(page.getByRole('heading', { name: 'כל מדריכי היישום' })).toBeVisible()
  await expect(page.locator('[data-toolkit-guide]')).toHaveCount(3)
  await expect(page.locator('[data-guide-soon="corners"]')).toBeVisible()
  await page.getByRole('button', { name: 'למדריך: הקיר המרכזי' }).click()
  await expect(page).toHaveURL(/\/guides\/main-wall/)
})

test('Hagar 29.12: the studio gives packages for free from the admin and gets a code to pass on', async ({ page }) => {
  await signIn(page, { is_admin: true })
  let sent: Record<string, unknown> | null = null
  await page.route('**/api/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/vouchers**', (r) => r.fulfill({ json: { vouchers: [] } }))
  await page.route('**/api/admin/vouchers/studio-gift', async (r) => {
    sent = r.request().postDataJSON()
    await r.fulfill({ status: 201, json: { voucher: { code: 'PD-GIFT2345', redeemUrl: 'https://www.petite-dreams.com/gift/redeem/PD-GIFT2345' }, emailed: false } })
  })
  await page.goto('/admin?tab=vouchers')
  const card = page.locator('[data-studio-gift]')
  await card.getByRole('button', { name: 'יצירת מתנת סטודיו' }).click()
  await card.getByLabel('שם מקבלי המתנה').fill('משפחת כהן')
  await card.getByLabel('מספר חבילות').fill('2')
  await card.getByLabel(/הערה פנימית/).fill('לקוחת בטא')
  // Personal by default, and then the address is needed. Nothing is issued before the summary is confirmed.
  await expect(card.getByRole('button', { name: 'המשך לאישור' })).toBeDisabled()
  await card.getByLabel(/ניתנת להעברה/).check()
  await card.getByRole('button', { name: 'המשך לאישור' }).click()
  await expect(card.locator('[data-studio-gift-confirm]')).toContainText('2 חבילות עיצוב למשפחת כהן, ללא תשלום')
  expect(sent).toBeNull()
  if (process.env.SHOT) await card.screenshot({ path: process.env.SHOT + '/gift-admin.png' })
  await card.getByRole('button', { name: 'אישור והנפקה' }).click()
  await expect(page.locator('[data-studio-gift-issued]')).toContainText('PD-GIFT2345')
  expect(sent).toMatchObject({ packagesCount: 2, recipientNames: 'משפחת כהן', internalNote: 'לקוחת בטא', personal: false, sendEmail: false })
})

for (const width of [390, 1280]) {
  test('help bot: questionnaire CTA keeps existing answers at width ' + width, async ({page}) => {
    await page.setViewportSize({width,height:844})
    await page.addInitScript(()=>localStorage.setItem('pd_cookie_consent','accepted'))
    await page.route('**/api/**',route=>route.fulfill({json:{}}))
    await page.route('**/api/help/chat',route=>route.fulfill({json:{reply:'[לשאלון ההתאמה](/questionnaire)'}}))
    await page.goto('/faq')
    const opener=page.locator(width<1024?'[data-help-open-header]':'[data-help-open]')
    const panel=page.locator('[data-help-panel]')
    await opener.click()
    await panel.getByText('כמה עולה חבילת עיצוב?',{exact:true}).click()
    await expect(panel.locator('[data-help-suggestions]')).toHaveCount(0)
    await panel.getByRole('link',{name:'לשאלון ההתאמה'}).click()
    await expect(page).toHaveURL(/\/questionnaire$/)
    await expect(panel).toBeHidden()
    const input=page.getByPlaceholder('שם הילד/ה')
    await input.fill('בדיקה')
    await opener.click()
    await panel.getByRole('link',{name:'לשאלון ההתאמה'}).click()
    await expect(panel).toBeHidden()
    await expect(input).toHaveValue('בדיקה')
    await page.goBack()
    await expect(page).toHaveURL(/\/faq$/)
  })
}
