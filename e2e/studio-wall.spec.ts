import { expect, test, type Page } from '@playwright/test'

/** Package 03: main wall, shades, collection list and stages in the Design Builder (mocked API). */
const USER_ID = '11111111-1111-4111-8111-111111111111'

async function openStudio(page: Page) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, exp, role: 'authenticated', email: 'a@example.com' })}.sig`
  const user = { id: USER_ID, email: 'a@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  await page.addInitScript((v) => { localStorage.setItem('sb-mock-auth-token', v); localStorage.setItem('pd_cookie_consent', 'accepted') },
    JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }))
  await page.route('https://mock.supabase.co/**', (r) => {
    const url = r.request().url()
    if (url.includes('/auth/v1/user')) return r.fulfill({ json: user })
    if (url.includes('petite_profiles')) return r.fulfill({ json: [{ id: USER_ID, email: 'a@example.com', name: 'א', is_admin: true, purchased_packages: [], children: [] }] })
    return r.fulfill({ json: [] })
  })
  const items = [['0', 'מנורת ראטן'], ['1', 'מנורת עץ'], ['2', 'שטיח עגול']].map(([id, title]) => ({
    title, id, kind: 'product', image: '/studio-icon-192.png', url: 'https://example.com/' + id, price: '25 ILS', supplier: 'shop', note: '', themeKeys: [],
  }))
  const state: { revision: string; workspace: any } = { revision: '', workspace: null }
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => {
    if (r.request().method() === 'PUT') Object.assign(state, r.request().postDataJSON(), { revision: crypto.randomUUID() })
    return r.fulfill({ json: state })
  })
  page.on('dialog', (d) => d.accept())
  await page.goto('/studio?builder=1')
  const root = page.locator('.db')
  for (let i = 0; i < 3; i++) await root.getByRole('button', { name: 'אישור', exact: true }).click()
  await root.getByRole('button', { name: 'לוח עיצוב', exact: true }).click()
  return { root, state }
}

test('main wall: legal compositions only, shades start unverified, unknown code invents no HEX, and it survives a reload', async ({ page }) => {
  const { root, state } = await openStudio(page)
  await root.getByRole('button', { name: /קיר וגוונים/ }).click()
  const wall = root.locator('#db-wall')
  await expect(wall).toHaveAttribute('open', '')
  await wall.getByRole('button', { name: 'קיר אחד מלא' }).click()
  const composition = wall.getByLabel('קומפוזיציית תמונות')
  await composition.selectOption('C06')
  await expect(wall.getByText('קרניז על קו הצבע')).toHaveCount(0)
  // Six pictures are blocked on a 120 cm lower paint: the choice is dropped and not offered.
  await wall.getByRole('button', { name: 'צביעה תחתונה היקפית' }).click()
  await expect(composition).toHaveValue('')
  await expect(composition.locator('option[value=C06]')).toHaveCount(0)
  await composition.selectOption('C02')
  await wall.getByLabel(/קרניז על קו הצבע/).check()

  await wall.getByRole('button', { name: '+ גוון' }).click()
  const form = wall.getByRole('region', { name: 'עריכת גוון' })
  await form.getByLabel('קוד נירלט').fill('IS 9999')
  await form.getByRole('button', { name: 'איתור לפי קוד' }).click()
  await expect(form.getByRole('alert')).toContainText('לא נמצא')
  await expect(form.getByLabel('HEX')).toHaveValue('')
  await form.getByLabel('קוד נירלט').fill('nrc006')
  await form.getByRole('button', { name: 'איתור לפי קוד' }).click()
  await form.getByRole('button', { name: 'שמירת הגוון' }).click()
  await expect(wall.locator('[data-shade]')).toHaveCount(1)
  const verified = wall.getByLabel('אומת מול המניפה')
  await expect(verified).not.toBeChecked()
  await verified.check()
  // Editing the colour cancels the check that was made on the previous one.
  await wall.getByRole('button', { name: 'עריכה' }).click()
  await form.getByLabel('HEX').fill('#112233')
  await form.getByRole('button', { name: 'שמירת הגוון' }).click()
  await expect(verified).not.toBeChecked()

  await expect(wall.locator('[data-shade-mismatch]')).toContainText('#E2DDCD')
  await expect(root.getByRole('status').first()).toContainText('מסונכרן')
  expect(state.workspace.boards[0]).toMatchObject({ wallLayout: 'PD-W01', composition: 'C02', cornice: true, shades: [{ hex: '#112233', verified: false }] })
  await page.reload()
  await root.getByRole('button', { name: 'לוח עיצוב', exact: true }).click()
  await root.getByRole('button', { name: /קיר וגוונים/ }).click()
  await expect(wall.getByRole('button', { name: 'צביעה תחתונה היקפית' })).toHaveAttribute('aria-pressed', 'true')
  await expect(wall.locator('[data-shade]')).toContainText('#112233')
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/wall.png', fullPage: true })
  await root.getByRole('button', { name: 'הפקה', exact: true }).click()
  await expect(root.getByText(/גווני קיר 1\/4/)).toContainText('גווני קיר שלא אומתו: 1')
})

test('Enchanted Woodland draft: 31 open lines, a line closes only with a real library product, and removing the product reopens it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { root, state } = await openStudio(page)
  await root.getByRole('button', { name: 'טיוטת Enchanted Woodland' }).click()
  const plan = root.locator('#db-plan')
  await root.getByRole('button', { name: /בחירת פריטים/ }).click()
  await expect(plan.locator('[data-plan-item=open]')).toHaveCount(31)
  await expect(root.locator('.db-canvas button')).toHaveCount(0)
  await expect(plan.getByText('קונספט בלבד')).toHaveCount(4)
  // An alternative needs the main item first.
  await expect(plan.getByLabel('חיבור מוצר: ראטן דו־שכבתי')).toHaveCount(0)
  await plan.getByLabel('חיבור מוצר: מנורת תקרה עלי כותרת').selectOption('0')
  await plan.getByLabel('חיבור מוצר: ראטן דו־שכבתי').selectOption('1')
  await expect(plan.locator('[data-plan-item=done]')).toHaveCount(2)
  await expect(root.getByRole('status').first()).toContainText('מסונכרן')
  const board = state.workspace.boards[0]
  expect(board.pieces.map((p: { id: string }) => p.id)).toEqual(['0'])
  expect(board.options).toEqual([{ id: '1', approved: false }])
  expect(board.shades).toBeUndefined()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/plan.png' })
  await root.locator('.db-canvas button').click()
  await root.getByRole('button', { name: 'הסרה מהלוח' }).click()
  await expect(plan.locator('[data-plan-item=done]')).toHaveCount(1)
  await plan.getByRole('button', { name: 'לא נדרש: ינשוף מיני' }).click()
  await expect(plan.locator('[data-plan-item]')).toHaveCount(30)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
