import { expect, test, type Page } from '@playwright/test'

/** Uploads, moodboard, item alternatives, studio views and admin reports (mocked API). */
const USER_ID = '11111111-1111-4111-8111-111111111111'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function admin(page: Page, rows: unknown[] = [], profile: object = {}) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, exp, role: 'authenticated', email: 'a@example.com' })}.sig`
  const user = { id: USER_ID, email: 'a@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  await page.addInitScript((v) => { localStorage.setItem('sb-mock-auth-token', v); localStorage.setItem('pd_cookie_consent', 'accepted') },
    JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }))
  const uploads = { fail: 0, sent: 0 }
  const saves: any[] = []
  const db = { failSave: false }
  await page.route('https://mock.supabase.co/**', (r) => {
    const req = r.request(), url = req.url()
    if (url.includes('/auth/v1/user')) return r.fulfill({ json: user })
    if (url.includes('petite_profiles')) return r.fulfill({ json: [{ id: USER_ID, email: 'a@example.com', name: 'א', is_admin: true, purchased_packages: [], children: [], ...profile }] })
    if (url.includes('/storage/v1/object/public/')) return r.fulfill({ body: PNG, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } })
    if (url.includes('/storage/v1/object/')) {
      uploads.sent++
      if (uploads.fail-- > 0) return r.abort('connectionreset')
      return r.fulfill({ json: { Key: 'x' } })
    }
    if (url.includes('/rest/v1/app_packages')) {
      if (req.method() === 'POST') {
        if (db.failSave) return r.fulfill({ status: 500, json: { message: 'boom' } })
        const sent = [req.postDataJSON()].flat().filter((x) => String(x?.id).startsWith('theme-media:'))
        saves.push(...sent)
        return r.fulfill({ status: 201, json: [] })
      }
      return r.fulfill({ json: rows })
    }
    return r.fulfill({ json: [] })
  })
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  page.on('dialog', (d) => d.accept())
  return { uploads, saves, db }
}

/** Answers in the real shape, so every admin tab renders its content. */
async function adminData(page: Page) {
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
  await page.route('**/api/admin/affiliate/report**', (route) => route.fulfill({ json: { providers: [{ id: 'aliexpress', label: 'AliExpress', configured: false }], clicks: [], clicksError: '', orders: null, ordersError: '' } }))
  await page.route('**/api/admin/orders?**', (route) => route.fulfill({ json: { orders: [], total: 0 } }))
  await page.route('**/api/admin/packages/overview', (route) => route.fulfill({ json: { purchases: [], linkProblems: [] } }))
  await page.route('**/api/ella/knowledge', (route) => route.fulfill({ json: { enabled: false, open: false, missing: [], records: [] } }))
  await page.route('**/api/admin/settings', (route) => route.fulfill({ json: { packageMapping: null, themeColorScales: {}, roomPrice: 540, giftVoucherPrices: {}, giftVoucherEmail: {}, guideVideos: [], applicationGuides: [], magazineArticles: [], emailConfigured: true, paymentProvider: '' } }))
}

async function studio(page: Page) {
  const ctx = await admin(page)
  const items = [['0', 'מנורת ראטן'], ['1', 'מנורת עץ'], ['2', 'מנורת פשתן'], ['3', 'מנורת קש'], ['4', 'שטיח עגול']].map(([id, title]) => ({
    title, id, kind: 'product', image: '/studio-icon-192.png', url: 'https://example.com/' + id, price: id === '4' ? '' : '25 ILS', supplier: 'shop', note: '', themeKeys: [],
  }))
  const state: { revision: string; workspace: any } = { revision: '', workspace: null }
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/queue', (r) => r.fulfill({ json: { jobs: [], estimatedUsd: 0 } }))
  await page.route('**/api/admin/studio/builder', (r) => {
    if (r.request().method() === 'PUT') Object.assign(state, r.request().postDataJSON(), { revision: crypto.randomUUID() })
    return r.fulfill({ json: state })
  })
  await page.goto('/studio?builder=1')
  const root = page.locator('.db')
  await root.getByRole('button', { name: 'הצעות AI', exact: true }).click()
  for (let i = 0; i < 5; i++) await root.getByRole('button', { name: 'אישור', exact: true }).click()
  await root.getByRole('button', { name: 'יצירה', exact: true }).click()
  return { ...ctx, root, state }
}

test('studio: alternatives of the marked item, moodboard palette and materials, approval that lapses, and the management views', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const { root, state, uploads } = await studio(page)
  await root.locator('#db-items').getByRole('button', { name: 'הוספה', exact: true }).click()
  await root.getByRole('region', { name: 'הוספה מהספרייה' }).getByRole('button', { name: /מנורת ראטן/ }).click()
  const alts = root.getByRole('region', { name: 'חלופות למנורת ראטן' })
  await expect(alts.locator('article')).toHaveCount(3)
  await alts.locator('article', { hasText: 'מנורת עץ' }).getByRole('button', { name: /Mix/ }).click()
  await alts.locator('article', { hasText: 'מנורת פשתן' }).getByRole('button', { name: /Mix/ }).click()
  await expect(alts.locator('article', { hasText: 'מנורת קש' }).getByRole('button', { name: /Mix/ })).toBeDisabled()
  await alts.locator('article', { hasText: 'מנורת עץ' }).getByRole('button', { name: 'בחירה כראשית' }).click()
  await expect(root.getByRole('region', { name: 'חלופות למנורת עץ' }).locator('[data-alt=chosen]')).toHaveCount(2)

  const mood = root.locator('#db-moodboard')
  const palette = root.locator('#db-palette')
  await expect(mood.getByRole('button', { name: 'אישור המודבורד' })).toBeDisabled()
  await palette.getByRole('button', { name: 'דגימה מתמונות הפריטים' }).click()
  await expect(palette.locator('[data-palette=photo]')).toHaveCount(1)
  await palette.getByRole('button', { name: 'השלמה מסקלת הצבעים' }).click()
  await palette.getByText('הוספת חומר חדש').click()
  await palette.getByLabel('שם החומר').fill('ראטן קלוע')
  await palette.getByLabel('תקריב מתוך פריט').selectOption('1')
  await palette.getByRole('button', { name: 'הוספת החומר' }).click()
  // An uploaded inspiration picture: the first try fails, the retry of the same file succeeds.
  uploads.fail = 1
  await root.getByLabel('הוספת תמונת השראה').setInputFiles({ name: 'inspo.png', mimeType: 'image/png', buffer: PNG })
  const tray = page.locator('[data-upload-tray]')
  await expect(tray.getByRole('alert')).toContainText('החיבור נקטע')
  await tray.getByRole('button', { name: 'ניסיון חוזר' }).click()
  await expect(tray.locator('[data-upload=done]')).toContainText('שנ׳')
  await expect(root.locator('#db-direction').getByText('השראה', { exact: true }).first()).toBeVisible()

  // Up to six: whatever the scale did not fill is chosen by hand.
  for (const hex of ['#101010', '#2060a0', '#a02060', '#20a060', '#a0a020']) {
    const color = palette.getByLabel('בחירת גוון')
    if (!(await color.count())) break
    await color.fill(hex)
    await palette.getByRole('button', { name: 'הוספת גוון ידני' }).click()
  }
  await expect(palette.locator('[data-palette]')).toHaveCount(6)
  await mood.getByRole('button', { name: 'אישור המודבורד' }).click()
  await expect(mood.locator('[data-moodboard=approved]')).toBeVisible()
  if (process.env.SHOT) await mood.screenshot({ path: process.env.SHOT + '/mood.png' })
  await expect(root.getByRole('status').first()).toContainText('מסונכרן')
  expect(state.workspace.boards[0]).toMatchObject({ pieces: [{ id: '1' }], options: [{ id: '0', approved: false }, { id: '2' }], materials: [{ name: 'ראטן קלוע', productId: '1' }] })
  // An X on the moodboard takes the sample off it only: the product stays, the approval lapses, and the catalogue brings the material back.
  await mood.getByRole('button', { name: 'הסרת הדוגמית ראטן קלוע מהמודבורד' }).click()
  await expect(mood.locator('[data-moodboard=approved]')).toHaveCount(0)
  await expect(root.locator('[data-items] > li')).toHaveCount(1)
  await palette.getByRole('button', { name: '+ מהקטלוג' }).click()
  await palette.getByRole('region', { name: 'קטלוג החומרים' }).getByRole('button', { name: /ראטן קלוע/ }).click()
  await expect(palette.locator('[data-material]')).toHaveCount(1)
  await palette.getByRole('button', { name: /^הסרת הגוון/ }).first().click()
  await expect(palette.locator('[data-palette]')).toHaveCount(5)
  await palette.getByRole('button', { name: /החזרת הדוגמיות/ }).click()
  await expect(palette.locator('[data-palette]')).toHaveCount(6)

  const tool = async (name: string) => { await root.getByRole('button', { name: 'כלי סטודיו' }).click(); await root.getByRole('group', { name: 'כלי הסטודיו' }).getByRole('button', { name, exact: true }).click() }
  await tool('מקורות וספקים')
  await expect(root.locator('[data-supplier=shop] td')).toHaveText(['5', '0', '1', '0', 'לא נבדק'])
  await tool('הפקה ובקרה')
  await expect(root.locator('[data-control]')).toHaveCount(1)
  await root.getByRole('button', { name: 'הקולקציות שלי' }).click()
  await expect(root.locator('[data-collections=work] .db-collections button')).toHaveCount(1)
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    for (const name of ['הקולקציות שלי', 'מקורות וספקים', 'הפקה ובקרה', 'ספריית טיפולי קיר', 'חומרים וטקסטורות', 'ספרייה', 'הצעות AI', 'יצירה']) {
      if (/מקורות|הפקה|טיפולי|חומרים/.test(name)) await tool(name)
      else await root.getByRole('button', { name, exact: true }).click()
      expect(await noOverflow(page), name + ' ' + width).toBeLessThanOrEqual(0)
    }
  }
  if (process.env.SHOT) {
    await page.setViewportSize({ width: 390, height: 844 })
    await root.getByRole('button', { name: 'יצירה', exact: true }).click()
    await page.screenshot({ path: process.env.SHOT + '/board-m.png', fullPage: true })
    await root.getByRole('button', { name: 'הקולקציות שלי' }).click()
    await page.screenshot({ path: process.env.SHOT + '/coll-m.png' })
  }
})

test('studio: fields that matter for the kind of product come first', async ({ page }) => {
  const { root } = await studio(page)
  await root.getByRole('button', { name: 'ספרייה', exact: true }).click()
  await root.getByRole('button', { name: /שטיח עגול/ }).click()
  await root.getByText('עריכת פרטים, תיוג והוראות').click()
  await expect(root.getByLabel('אורך בס״מ')).toBeVisible()
  await expect(root.getByLabel('כיסוי לאריזה במ״ר לפי יצרן')).toBeHidden()
  await root.getByText('שדות נוספים, לא חיוניים לשטיח').click()
  await expect(root.getByLabel('כיסוי לאריזה במ״ר לפי יצרן')).toBeVisible()
})

test('admin media: a failed upload or save keeps the previous image, and a builder value can be restored', async ({ page }) => {
  const img = (n: string) => `https://mock.supabase.co/storage/v1/object/public/package-images/${n}.png`
  const media = { teasers: { 'warm-natural': img('T') }, renders: {}, roomDetails: { 'warm-natural:paint': { wallHex: '#445566' } }, builder: { at: '', board: 'x', teasers: { 'warm-natural': img('T') }, renders: {}, roomDetails: { 'warm-natural:paint': { wallHex: '#112233' } } } }
  const theme = { id: 'studiotest', gender: 'boy', ageId: '0-2', name: 'נושא בדיקה', concept: '' }
  const { uploads, saves, db } = await admin(page, [
    { id: 'catalog:custom-themes', data: { id: 'catalog:custom-themes', themes: [theme] } },
    { id: 'theme-media:boy:0-2:studiotest', data: { id: 'theme-media:boy:0-2:studiotest', kind: 'theme-media', media } },
  ])
  await page.route('**/api/admin/settings', (r) => r.fulfill({ json: { packageMapping: null, themeColorScales: { 'boy:0-2:studiotest': ['warm-natural'] } } }))
  await page.goto('/admin?tab=packages&theme=boy:0-2:studiotest')
  await page.getByRole('button', { name: /הדמיות וטיזרים/ }).first().click()
  const cell = page.locator('div.space-y-1\\.5').filter({ has: page.locator('[data-builder]') }).first()
  await expect(cell.locator('[data-builder=same]')).toBeVisible()
  uploads.fail = 1
  const pick = { name: 'new.png', mimeType: 'image/png', buffer: PNG }
  await cell.locator('input[type=file]').setInputFiles(pick)
  const tray = page.locator('[data-upload-tray]')
  await expect(tray.getByRole('alert')).toContainText('הקובץ הקודם לא השתנה')
  await expect(cell.locator('img')).toHaveAttribute('src', img('T'))
  expect(saves).toHaveLength(0)
  db.failSave = true
  await tray.getByRole('button', { name: 'ניסיון חוזר' }).click()
  const message = page.locator('[data-media-message]')
  await expect(message).toContainText('השמירה נכשלה')
  await expect(cell.locator('img')).toHaveAttribute('src', img('T'))
  db.failSave = false
  const sent = uploads.sent
  await message.getByRole('button', { name: 'שמירה חוזרת' }).click()
  await expect(cell.locator('[data-builder=overridden]')).toBeVisible()
  expect(uploads.sent).toBe(sent)
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/media.png' })
  await cell.getByRole('button', { name: 'החזרה לתמונה מהבילדר' }).click()
  await expect(cell.locator('img')).toHaveAttribute('src', img('T'))
  await page.getByRole('button', { name: 'HEX הגוון · החזרה' }).click()
  await expect(page.locator('[data-builder-overrides]')).toHaveCount(0)
  expect(saves.at(-1).data.media.roomDetails['warm-natural:paint'].wallHex).toBe('#112233')
})

test('admin: customer product reports are listed, handled and reopened; every admin tab fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await admin(page)
  await adminData(page)
  const report = { id: 'r1', created_at: '2026-12-26T10:00:00Z', handled_at: null, status: 'open', email: 'p@example.com', customer_name: 'דנה', package_id: 'dinosaurs-boy-3-5-warm-natural', item_name: 'מנורת ירח', category: 'תאורה', variant: '', supplier: 'shop', link: 'https://example.com/x' }
  await page.route('**/api/admin/links**', (r) => r.fulfill({ json: { links: [], counts: { ok: 0, broken: 0, unverified: 0, total: 0 }, lastRun: null, activeRun: null } }))
  await page.route('**/api/admin/product-reports', (r) => r.fulfill({ json: { reports: [report] } }))
  await page.route('**/api/admin/product-reports/r1', (r) => r.fulfill({ json: { report: { ...report, status: r.request().postDataJSON().status, handled_at: '2026-12-27T10:00:00Z' } } }))
  await page.goto('/admin?tab=links')
  const box = page.locator('[data-product-reports]')
  await expect(box).toContainText('1 פתוחים')
  await box.getByRole('button', { name: 'טופל' }).click()
  await expect(box).toContainText('אין דיווחים פתוחים')
  await box.getByLabel('להציג גם דיווחים שטופלו').check()
  await expect(box.locator('[data-report=handled]')).toHaveCount(1)
  for (const tab of ['dashboard', 'orders', 'influencers', 'vouchers', 'links', 'affiliate', 'studio', 'manage', 'packages', 'colors', 'walls', 'site', 'consult', 'settings']) {
    await page.goto('/admin?tab=' + tab)
    await expect.soft(page.locator('[aria-current=page]').first(), tab).toBeVisible()
    await page.waitForTimeout(300)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/adm-${tab}.png` })
    await expect.soft(page.getByText('משהו לא נטען כמו שצריך'), tab).toHaveCount(0)
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 844 })
      expect.soft(await noOverflow(page), `${tab} ${width}`).toBeLessThanOrEqual(0)
    }
  }
})

test('Ella: closed for customers by default; when open, a room is chosen and the conversation belongs to it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await admin(page, [], { is_admin: false, purchased_packages: ['fairies-magic-forest-girl-3-5-warm-natural'], children: [{ name: 'נועה', age: 4, packageId: 'fairies-magic-forest-girl-3-5-warm-natural', purchaseDate: '2026-02-10T10:00:00Z', gender: 'girl', theme: 'יער קסום', roomId: 'r1', orderItemId: 'r1', roomChildren: [{ name: 'נועה', age: 4, gender: 'girl' }] }] })
  let open = false
  const sent: any[] = []
  let fail = true
  const rooms = [{ id: 'r1', name: 'יער קסום', children: ['נועה'] }, { id: 'r2', name: 'ספארי', children: ['איתי', 'דן'], packageId: 'p2' }]
  await page.route('**/api/ella/status', (r) => r.fulfill({ json: { open, photos: open, dictation: open, playback: open, rooms: open ? rooms : [] } }))
  await page.route('**/api/ella/chat', (r) => {
    sent.push(r.request().postDataJSON())
    if (fail) { fail = false; return r.fulfill({ status: 502, json: { error: 'לא הצלחתי לענות כרגע, נסו שוב' } }) }
    return r.fulfill({ json: {
      reply: 'הייתי מתחילה בגוון מרווה מעושן, כי הוא מתחבר היטב לעץ ולטקסטיל. [למדריך](/guides/main-wall) [רע](javascript:alert(1))',
      shades: [{ name: 'מרווה מעושן', code: '', hex: '#9A9F80', note: 'בחירת הסטודיו' }, { name: 'בז׳ חם', code: '', hex: '#CBBDA8', note: 'חלופת הסטודיו' }],
      products: [{ name: 'שטיח עגול טבעי', image: '', price: '', note: 'מתוך החבילה', href: '/package/p2?room=r2&view=shopping' }],
      actions: [{ key: 'open_mix_match', label: 'לחלופות ב־Mix & Match', href: '/package/p2?room=r2&view=mix' }],
    } })
  })
  let denied = false
  const kept: any[] = [], pictures: any[] = []
  await page.route('**/api/ella/keep', (r) => { kept.push(r.request().postDataJSON()); return r.fulfill({ json: { line: 'x' } }) })
  await page.route('**/api/rooms/mix-match', (r) => { pictures.push(r.request().postDataJSON()); return pictures.length === 1 ? r.fulfill({ status: 502, json: { error: 'x' } }) : r.fulfill({ json: { id: 'v1', imageUrl: '/assets/qa3/club-storage.webp' } }) })
  await page.exposeFunction('micDenied', () => denied)
  await page.addInitScript(() => {
    (window as any).SpeechRecognition = class {
      onresult: any; onerror: any; onend: any
      async start() { (window as any).mic = 'on'; if (await (window as any).micDenied()) { this.onerror({ error: 'not-allowed' }); this.onend() } else this.onresult({ results: [[{ transcript: 'איזה שטיח מתאים' }]] }) }
      abort() { (window as any).mic = 'off' }
      stop() {}
    }
  })
  await page.goto('/account')
  const cta = page.getByRole('button', { name: /להתייעצות עם אלה/ })
  await expect(cta).toBeDisabled()
  open = true
  await page.reload()
  await cta.click()
  const chat = page.getByRole('dialog', { name: 'שיחה עם Ella' })
  await expect(chat.getByLabel('הודעה לאלה')).toBeDisabled()
  await chat.getByLabel('על איזה חדר תרצו להתייעץ?').selectOption('r2')
  await chat.getByRole('button', { name: 'מתלבטים בגוון?' }).click()
  await expect(chat.getByRole('alert')).toContainText('לא הצלחתי לענות')
  await chat.getByRole('button', { name: 'ניסיון חוזר' }).click()
  await expect(chat.locator('[data-ella-message=assistant]').last()).toContainText('הייתי מתחילה בגוון')
  await expect(chat.locator('[data-ella-message=user]')).toHaveCount(1)
  await expect(chat.getByRole('link')).toHaveText(['למדריך', 'לפריט ברשימת הקניות', 'לחלופות ב־Mix & Match'])
  await expect(chat.locator('[data-ella-shades] figure')).toHaveCount(2)
  expect(sent[1]).toEqual({ messages: [{ role: 'user', text: 'מתלבטים בגוון?' }], roomId: 'r2', screen: 'club' })
  const box = (role: string) => chat.locator(`[data-ella-message=${role}]`).last().evaluate((e) => { const b = e.getBoundingClientRect(); return b.left < innerWidth - b.right ? 'left' : 'right' })
  expect([await box('assistant'), await box('user')]).toEqual(['left', 'right'])
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/ella-m.png' })
  await page.setViewportSize({ width: 1280, height: 800 })
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/ella-d.png' })
  // Keeping a recommendation: says what and where, saves only on the second click. No photo yet, so no picture is offered.
  await expect(chat.getByRole('button', { name: 'להמחשה בצילום שלכם' })).toHaveCount(0)
  await chat.getByRole('button', { name: '+ שמירה לבחירות שלי' }).click()
  await expect(chat.locator('[data-ella-keep]')).toContainText('החדר של איתי ודן')
  expect(kept).toEqual([])
  await chat.getByLabel('מה לשמור').selectOption('שטיח עגול טבעי')
  await chat.getByRole('button', { name: 'שמירה', exact: true }).click()
  await expect(chat.getByText(/נשמר ב״פתק לעצמי״/)).toBeVisible()
  expect(kept).toEqual([{ roomId: 'r2', name: 'שטיח עגול טבעי' }])
  // Dictation fills the box and waits for the customer; closing the chat stops the microphone.
  await chat.getByRole('button', { name: 'הכתבה' }).click()
  await expect(chat.getByLabel('הודעה לאלה')).toHaveValue('איזה שטיח מתאים')
  await expect(chat.getByText(/אני מקשיבה/)).toBeVisible()
  expect(sent).toHaveLength(2)
  // Minimised, the conversation waits; a photo goes with one message only and can be removed before that.
  await chat.getByRole('button', { name: 'מזעור השיחה' }).click()
  await expect(chat).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).mic)).toBe('off')
  await page.getByRole('button', { name: /להמשך השיחה עם אלה/ }).click()
  await expect(chat.locator('[data-ella-message=user]')).toHaveCount(1)
  denied = true
  await chat.getByRole('button', { name: 'הכתבה' }).click()
  await expect(chat.getByText(/אין גישה למיקרופון/)).toBeVisible()
  const picture = { name: 'room.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }
  const file = chat.locator('input[type=file]')
  await file.setInputFiles(picture)
  await chat.getByRole('button', { name: 'הסרת התמונה' }).click()
  await expect(chat.locator('[data-ella-photo]')).toHaveCount(0)
  await file.setInputFiles(picture)
  await expect(chat.locator('[data-ella-photo]')).toBeVisible()
  await chat.getByLabel('הודעה לאלה').fill('זה הקיר שלנו')
  await chat.getByRole('button', { name: 'שליחה' }).click()
  await expect(chat.locator('[data-ella-message=user]')).toHaveCount(2)
  await expect.poll(() => sent.length).toBe(3)
  expect(sent[2].photo).toMatch(/^data:image\/jpeg;base64,/)
  expect(JSON.stringify(sent[2].messages)).not.toContain('base64')
  // The picture is made only on a click, from the photo that was sent; a failure says so and can be repeated.
  const draw = chat.getByRole('button', { name: 'להמחשה בצילום שלכם' })
  await draw.click()
  await expect(chat.getByText(/לא הצלחנו ליצור המחשה/)).toBeVisible()
  await draw.click()
  await expect(chat.locator('[data-ella-picture]')).toContainText('לא מדידה')
  expect(pictures[1]).toMatchObject({ packageId: 'p2', wallColor: { name: 'מרווה מעושן', hex: '#9A9F80' } })
  await chat.getByLabel('על איזה חדר תרצו להתייעץ?').selectOption('r1')
  await expect(chat.locator('[data-ella-message=user]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(chat).toHaveCount(0)
  await page.getByRole('button', { name: /להמשך השיחה עם אלה/ }).click()
  await expect(chat).toBeVisible()
  await chat.getByRole('button', { name: 'סגירה' }).click()
  await expect(cta).toBeVisible()
})

test('admin: Ella’s knowledge is approved record by record, and she cannot be opened before the core is approved', async ({ page }) => {
  await admin(page)
  const record = { id: 'ELLA-SAFETY', domain: '13_safety', domainName: 'בטיחות ותחזוקה', kind: 'decided', topic: 'בטיחות', source: 'S01', revision: '1.0', status: 'draft', text: 'נוסח', never: 'אסור', example: 'דוגמה', triggers: ['קומתיים'], ask: [], ages: ['all'], core: true, approvedAt: '', approvedBy: '' }
  const view = (o = {}, v = {}) => ({ enabled: false, open: false, missing: ['בטיחות'], missingPublished:['בטיחות'], canApprove:true,releaseReady:true,records: [{ ...record, ...o }], ...v })
  const bodies: any[] = []
  await page.route('**/api/ella/knowledge', (r) => r.fulfill({ json: view() }))
  await page.route('**/api/ella/knowledge/ELLA-SAFETY', (r) => {
    const body = r.request().postDataJSON()
    bodies.push(body)
    return r.fulfill({ json: body.text ? view({ text: body.text, revision: '1.1' }) : view({ status: 'approved', revision:'1.1',text: 'נוסח חדש', approvedAt: '2026-12-27', approvedBy: 'הגר' }, { missing: [] }) })
  })
  await page.route('**/api/ella/knowledge/ELLA-SAFETY/qa',r=>r.fulfill({json:view({status:'approved',revision:'1.1',text:'נוסח חדש',qa:{pass:true,evidence:'mock',at:'2026-12-30'}},{missing:[]})}))
  await page.route('**/api/ella/knowledge/ELLA-SAFETY/publish',r=>r.fulfill({json:view({status:'approved',revision:'1.1',publishedRevision:'1.1',text:'נוסח חדש'},{missing:[],missingPublished:[]})}))
  await page.route('**/api/ella/enabled', (r) => r.fulfill({ json: view({ status: 'approved' }, { missing: [], enabled: true, open: true }) }))
  await page.goto('/admin?tab=studio')
  const box = page.locator('[data-ella-knowledge]')
  await expect(box.getByRole('button', { name: 'פתיחה ללקוחות' })).toBeDisabled()
  await box.locator('summary').click()
  await box.getByLabel('העמדה המקצועית: בטיחות').fill('נוסח חדש')
  await expect(box.getByRole('button', { name: 'אישור הידע' })).toHaveCount(0)
  await box.getByRole('button', { name: 'שמירת הנוסח כטיוטה' }).click()
  await box.getByRole('button', { name: 'אישור הידע' }).click()
  await expect(box.locator('[data-ella-record=approved]')).toHaveCount(1)
  expect(bodies).toEqual([{ text: 'נוסח חדש',revision:'1.0' }, { status: 'approved',revision:'1.1' }])
  await expect(box.getByRole('button',{name:'פתיחה ללקוחות'})).toBeDisabled()
  await box.getByRole('button',{name:'תשובת ניסיון / QA'}).click()
  await box.getByRole('button',{name:'פרסום ידע'}).click()
  await box.getByRole('button', { name: 'פתיחה ללקוחות' }).click()
  await expect(box).toContainText('פתוחה ללקוחות')
})

test('admin: the studio’s scenarios run against Ella, failures come first and stay after a reload', async ({ page }) => {
  await admin(page)
  await page.route('**/api/ella/knowledge', (r) => r.fulfill({ json: { enabled: false, open: false, photos: true, dictation: false, playback: false, scenarios: 3, missing: [], records: [] } }))
  await page.route('**/api/ella/scenarios', (r) => r.fulfill({ json: { scenarios: [{ id: 'A', priority: 'P0', given: '', ask: 'שאלה א', expected: 'ציפייה א' }, { id: 'B', priority: 'P0', given: '', ask: 'שאלה ב', expected: 'ציפייה ב' }, { id: 'C', priority: 'P1', given: '', ask: 'שאלה ג', expected: 'ציפייה ג' }] } }))
  const ran: string[] = []
  await page.route('**/api/ella/scenarios/*', (r) => { const id = r.request().url().split('/').pop()!; ran.push(id); return r.fulfill({ json: { id, pass: id === 'A', reply: 'תשובה ' + id, reason: 'סיבה' } }) })
  await page.goto('/admin?tab=studio')
  const box = page.locator('[data-ella-scenarios]')
  await box.locator('summary').first().click()
  await box.getByRole('button', { name: 'הרצת התרחישים הקריטיים' }).click()
  await expect(box).toContainText('2 מתוך 3 נבדקו · 0 חסומים · 1 לבדיקה')
  expect(ran.sort()).toEqual(['A', 'B'])
  await expect(box.locator('details summary')).toHaveText([/שאלה ב/, /שאלה א/])
  await page.reload()
  await expect(box).toContainText('2 מתוך 3 נבדקו')
})
