import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

/** Studio V18.1: samples, conditional compositions, the moodboard JPEG inside the render request, and direct entry (mocked API). */
const USER_ID = '11111111-1111-4111-8111-111111111111'
const board = (over: object = {}) => ({
  id: 'b1', name: 'גן ראטן', nameEn: 'Rattan Garden', concept: 'שקט', age: '0-2', gender: 'boy', scale: 'warm-natural', style: 'Nordic', topic: 'חיות יער', roomWidth: 350, roomHeight: 240, base: '/assets/hero-room.jpg',
  pieces: [{ id: '0', x: 5, y: 5, w: 30, locked: false, qty: 1 }, { id: '1', x: 40, y: 40, w: 30, locked: true, qty: 1 }], options: [], assets: [],
  wallLayout: 'PD-W01', composition: 'none', shades: [{ name: 'שמנת', code: 'NRC006', hex: '#E2DDCD', verified: true }],
  palette: [{ hex: '#8A6045', name: 'אגוז', from: 'manual' }], materials: [{ id: 'm1', name: 'ראטן קלוע', image: '/assets/hero-room.jpg', productId: '0' }], ...over,
})
async function studio(page: Page, over: object = {}, path = '/studio?builder=1') {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, exp, role: 'authenticated', email: 'a@example.com' })}.sig`
  const user = { id: USER_ID, email: 'a@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  await page.addInitScript((v) => { localStorage.setItem('sb-mock-auth-token', v); localStorage.setItem('pd_cookie_consent', 'accepted') },
    JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }))
  const seen = { files: [] as Buffer[], renders: [] as any[], failUpload: false }
  await page.route('https://mock.supabase.co/**', (r) => {
    const url = r.request().url()
    if (url.includes('/auth/v1/user')) return r.fulfill({ json: user })
    if (url.includes('petite_profiles')) return r.fulfill({ json: [{ id: USER_ID, email: 'a@example.com', name: 'א', is_admin: true, purchased_packages: [], children: [] }] })
    if (url.includes('/storage/v1/object/') && r.request().method() === 'POST') {
      if (seen.failUpload) return r.fulfill({ status: 500, json: { message: 'boom' } })
      seen.files.push(r.request().postDataBuffer()!)
      return r.fulfill({ json: { Key: 'x' } })
    }
    return r.fulfill({ json: [] })
  })
  const items = [['0', 'מנורת ראטן'], ['1', 'שטיח עגול']].map(([id, title]) => ({ title, id, kind: 'product', image: '/studio-icon-192.png', url: 'https://example.com/' + id, price: '25 ILS', supplier: 'shop', note: '', themeKeys: [] }))
  const review = (category: string) => ({ status: 'approved', category })
  const state: { revision: string; workspace: any } = { revision: 'a', workspace: { version: 1, searches: [], reviews: { 0: review('תאורה'), 1: review('שטיח') }, boards: [board({ id: 'b0', name: 'לוח אחר', draft: undefined }), board(over)] } }
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => {
    if (r.request().method() === 'PUT') Object.assign(state, r.request().postDataJSON(), { revision: crypto.randomUUID() })
    return r.fulfill({ json: state })
  })
  await page.route('**/api/admin/products/store-image', (r) => r.fulfill({ status: 502, json: { error: 'x' } }))
  await page.route('**/api/admin/ai/generate', (r) => { seen.renders.push(r.request().postDataJSON()); return r.fulfill({ json: { url: '/assets/hero-room.jpg', model: 'gemini-image-a' } }) })
  page.on('dialog', (d) => d.accept())
  await page.goto(path)
  const root = page.locator('.db')
  await expect(root.locator('#db-moodboard')).toBeVisible()
  if (path === '/studio?builder=1') await root.getByLabel('בחירת לוח').selectOption('b1')
  return { root, state, seen }
}
/** The multipart body holds the JPEG: from its start marker to its end marker. */
const jpegOf = (body: Buffer) => body.subarray(body.indexOf(Buffer.from([0xff, 0xd8, 0xff])), body.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2)

test('V18: a render needs every approval, carries the JPEG drawn at that moment, and a failed picture stops the request', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const { root, state, seen } = await studio(page)
  const mood = root.locator('#db-moodboard'), render = root.locator('#db-render')
  const go = render.getByRole('button', { name: 'יצירה באמצעות AI' })
  await expect(render.locator('[data-moodboard=open]')).toContainText('אישור המודבורד')
  await expect(go).toBeDisabled()
  // One clean page, X buttons only on the screen.
  await expect(root.locator('.st-mood > .mb-art .mb-art-item')).toHaveCount(2)
  await expect(root.locator('.st-mood > .mb-art .mb-art-sample')).toHaveCount(3)
  const [file] = await Promise.all([page.waitForEvent('download'), mood.getByRole('button', { name: 'ייצוא JPEG' }).click()])
  expect(file.suggestedFilename()).toBe('Rattan Garden-warm-natural-moodboard.jpg')
  if (process.env.SHOT) await file.saveAs(process.env.SHOT + '/moodboard.jpg')
  await mood.getByRole('button', { name: 'ייצוא להדמיה' }).click()
  await expect(mood.locator('[data-moodboard=approved]')).toBeVisible()
  await go.click()
  await expect.poll(() => seen.renders.length).toBe(1)
  const refs = seen.renders[0].refs
  expect(seen.files).toHaveLength(2)
  expect(refs.moodboard.sha256).toBe(createHash('sha256').update(jpegOf(seen.files[1])).digest('hex'))
  expect(refs.moodboard).toMatchObject({ mimeType: 'image/jpeg', collectionVersionId: 'b1' })
  expect(refs.brief).toContain('Wall treatment: W01')
  expect(refs.brief).toContain('NRC006 · #E2DDCD')
  expect(refs.brief).toContain('ראטן קלוע')
  await expect.poll(() => state.workspace.boards[1].assets[0]?.moodboard).toBe(refs.moodboard.url)

  // A failed upload never reaches the paid engine, and any change after the approval asks for it again.
  seen.failUpload = true
  await go.click()
  const tray = page.locator('[data-upload-tray]')
  await expect(tray.getByRole('alert')).toBeVisible()
  expect(seen.renders).toHaveLength(1)
  await tray.getByRole('button', { name: 'ביטול' }).click()
  await expect(root.getByRole('alert').first()).toContainText('ההעלאה בוטלה')
  expect(seen.renders).toHaveLength(1)
  await mood.getByRole('button', { name: 'הסרת הדוגמית אגוז מהמודבורד' }).click()
  await expect(go).toBeDisabled()
})

test('V18: samples leave the moodboard only, and a wall sample never touches the shade itself', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { root, state } = await studio(page)
  const mood = root.locator('#db-moodboard')
  await mood.getByRole('button', { name: 'הסרת הדוגמית שמנת מהמודבורד' }).click()
  await mood.getByRole('button', { name: 'הסרת הדוגמית אגוז מהמודבורד' }).click()
  await mood.getByRole('button', { name: 'הסרת הדוגמית ראטן קלוע מהמודבורד' }).click()
  await expect(root.locator('.st-mood > .mb-art .mb-art-sample')).toHaveCount(0)
  await expect(root.locator('#db-wall [data-shade]')).toContainText('שמנת')
  await expect.poll(() => state.workspace.boards[1].removedPalette?.length).toBe(2)
  const saved = state.workspace.boards[1]
  expect(saved.shades[0]).toMatchObject({ code: 'NRC006', hex: '#E2DDCD' })
  expect(saved.pieces).toHaveLength(2)
  expect(saved.pieces[1].locked).toBe(true)
  expect(state.workspace.boards[0].materials).toHaveLength(1)
  await root.getByRole('button', { name: /החזרת הדוגמיות שהוסרו \(2\)/ }).click()
  await expect(root.locator('.st-mood > .mb-art .mb-art-sample')).toHaveCount(2)
  // A locked item has no X.
  await expect(root.locator('[data-item="1"] .st-x')).toHaveCount(0)
})

test('V18: a conditional composition counts only after the check, and a change asks for it again', async ({ page }) => {
  const { root } = await studio(page, { wallLayout: 'PD-W02', composition: undefined })
  const wall = root.locator('#db-wall'), open = root.locator('#db-render [data-moodboard=open]')
  await expect(open).toContainText('קומפוזיציית תמונות')
  const select = wall.getByLabel('קומפוזיציית תמונות')
  const conditional = await select.locator('option').evaluateAll((all) => all.filter((o) => /בתנאי/.test(o.textContent || '')).map((o) => (o as HTMLOptionElement).value))
  expect(conditional.length).toBeGreaterThan(0)
  await select.selectOption(conditional[0])
  await expect(open).toContainText('בדיקת ההתאמה')
  await wall.locator('[data-composition-check] input').check()
  await expect(open).not.toContainText('בדיקת ההתאמה')
  await select.selectOption('none')
  await select.selectOption(conditional[0])
  await wall.locator('[data-composition-check] input').uncheck()
  await expect(open).toContainText('בדיקת ההתאמה')
})

test('the real render lists missing input and rejects an unreadable room photo before uploading', async ({ page }) => {
  const { root, state, seen } = await studio(page, { base: '', pieces: [] })
  const render = root.locator('#db-render')
  const go = render.getByRole('button', { name: 'יצירה באמצעות AI' })
  await expect(go).toBeDisabled()
  await expect(render.locator('[data-render-missing]')).toContainText('תמונת החדר המקורית')
  await expect(render.locator('[data-render-missing]')).toContainText('לפחות מוצר אחד בלוח')
  await render.locator('input[type=file]').first().setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad photo') })
  await expect(render.locator('[data-render-error]')).toContainText('לא ניתן לקרוא את תמונת החדר')
  expect(seen.files).toHaveLength(0)
  expect(seen.renders).toHaveLength(0)
  expect(state.workspace.boards[1].base).toBe('')
})

test('V18: the admin opens Petite Studio in one press, and a package opens its own collection', async ({ page }) => {
  const { root } = await studio(page, { draft: 'boy:0-2:studiox1' }, '/studio?builder=1&collection=' + encodeURIComponent('boy:0-2:studiox1'))
  await expect(root.getByLabel('בחירת לוח')).toHaveValue('b1')
  await page.goto('/admin?tab=studio')
  await page.getByRole('link', { name: 'Petite Studio', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'בואי ניצור קולקציה' })).toBeVisible()
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0)
  }
})
