import { expect, test, type Page } from '@playwright/test'

const USER = '11111111-1111-4111-8111-111111111111'
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const token = `${b64({ alg: 'HS256' })}.${b64({ sub: USER, exp, role: 'authenticated' })}.sig`
const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${name}.png`, fullPage: true }) }
const image = '/studio-icon-192.png'

async function studio(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript((v) => { localStorage.setItem('sb-mock-auth-token', v); localStorage.setItem('pd_cookie_consent', 'accepted') },
    JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: USER, email: 'a@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }))
  await page.route('https://mock.supabase.co/**', (r) => {
    const u = r.request().url()
    if (u.includes('/auth/v1/user')) return r.fulfill({ json: { id: USER, email: 'a@example.com' } })
    if (u.includes('petite_profiles')) return r.fulfill({ json: [{ id: USER, email: 'a@example.com', is_admin: true, children: [], purchased_packages: [] }] })
    return r.fulfill({ json: [] })
  })
  const found = (id: string, title: string, sugCategory: string) => ({ id, kind: 'product', title, url: 'https://www.aliexpress.com/item/100500' + id + '0000.html', image, price: '89 ILS', supplier: 'AliExpress', note: '', themeKeys: [], folderId: '', productKey: id, createdAt: '2026-01-01', facts: { sugBy: 'ai', sugCategory, sugAge: '0-2', sugGender: 'girl', sugStyles: 'Nordic', sugColors: 'לבן', sugMaterials: 'פשתן', sugThemes: 'חיות יער', sugFor: 'לחישות היער', sugWhy:'מתאים לקונספט', qualityScore:'9', photoVerified:'yes', curationState:'qualified', skuId:id+'001', variantPrice:'89', currency:'ILS', variantSize:'30 cm', availability:'in', marketDelivery:'verified_match', checkedAt:'2027-01-01', productRating: '96.1%' } })
  const items = [found('1', 'מנורת פשתן תלויה', 'מנורה'), found('2', 'שטיח עופר עגול', 'שטיח'), found('3', 'הדפס שועל', 'תמונות'), found('4', 'מנורת עץ', 'מנורה'), found('5', 'מדף עץ', 'מדף')]
  const proposal = (id: string, name: string, nameEn: string) => ({ id, status: 'waiting', at: '2027-01-01T08:00:00Z', name, nameEn, story: 'חיות יער בסגנון נורדי.', world: 'עולם החיות', topic: 'חיות יער', age: '0-2', gender: 'girl', style: 'Nordic', scale: 'warm-natural', wallLayout: 'PD-W04', materials: ['עץ'], items: { lamp: ['1', '4'], rug: ['2'], art: ['3'], shelf: ['5'] }, missing: [{ category: 'ריהוט', name: 'ריהוט ראשי (ספק מקומי)' }] })
  const engine = { status: 'done', settings: { hours: 6, recurrence: 'daily', ages: ['0-2', '3-5'], gender: 'girl', maxProducts: 120, maxPending: 160, maxCollections: 8, aiCalls: 0 }, run: { startedAt: '2027-01-01T01:00:00Z', endsAt: '2027-01-01T07:00:00Z', lastTickAt: '2027-01-01T06:55:00Z', searches: 30, found: 900, filtered: 880, known: 9, added: 5, lighting: 2, collections: 2, aiCalls: 20 }, runs: [], log: [{ at: '2027-01-01T06:00:00Z', text: 'קולקציה חדשה לאישור' }], blockers: [{ code: 'scraping_credits', text: 'אין קרדיטים ב־ScrapingBee (נותרו 0 מתוך 1000).', at: '2027-01-01T06:55:00Z' }], current: null, connections: { aliexpress: true, ai: true, scraping: { state: 'no_credits', remaining: 0, max: 1000, renewalDate: '2027-02-01' } }, proposals: [proposal('11111111-aaaa-4aaa-8aaa-111111111111', 'לחישות היער', 'Woodland Whispers'), proposal('22222222-aaaa-4aaa-8aaa-111111111111', 'ארנבת באחו', 'Bunny Meadow')] }
  const state: any = { revision: 'a', workspace: { version: 1, boards: [{ id: 'b1', name: 'חדר חדש', concept: '', age: '0-2', gender: 'girl', scale: 'warm-natural', pieces: [], options: [], assets: [], base: '', roomWidth: 350 }], reviews: {}, searches: [] } }
  const sent: { url: string; body: any }[] = []
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => { if (r.request().method() === 'PUT') Object.assign(state, r.request().postDataJSON(), { revision: 'r' + Math.random() }); return r.fulfill({ json: state }) })
  await page.route('**/api/admin/studio/curation**', (r) => r.fulfill({ json: engine }))
  await page.route('**/api/admin/studio/curation/**', (r) => {
    const url = r.request().url(), body = r.request().postDataJSON()
    sent.push({ url, body })
    const p = engine.proposals.find((x) => url.endsWith(x.id))
    if (p) Object.assign(p, { status: body.decision, name: body.name || p.name, nameEn: body.nameEn || p.nameEn })
    if (url.endsWith('/start')) engine.status = 'running'
    if (url.endsWith('/pause')) engine.status = 'paused'
    return r.fulfill({ json: engine })
  })
  await page.route('**/api/admin/studio/directions**', (r) => {
    const q = new URL(r.request().url()).searchParams
    const topic = q.get('topic') || (q.get('world') ? 'חיות יער' : '')
    return r.fulfill({ json: { topics: [{ topic: 'חיות יער', fits: true }, { topic: 'דינוזאורים', fits: false }], directionsTopic: topic, directions: topic ? ['Nordic', 'Country', 'Vintage'].map((style, i) => ({ id: style, topic, style, scale: 'warm-natural', wallLayout: 'PD-W04', materials: ['עץ'], title: '', concept: 'כיוון ' + style, name: i ? '' : 'לחישות היער', nameEn: i ? '' : 'Woodland Whispers' })) : [] } })
  })
  await page.route('**/api/admin/studio/aliexpress-search', (r) => r.fulfill({ json: { searched: 'fabric pendant lamp', products: [{ id: '900', title: 'Linen Fabric Pendant Lamp', image, url: 'https://www.aliexpress.com/item/1005009000000.html', price: '120', currency: 'ILS', rating: '97%', purchases: '80', shop: '', partial: ['whale'], partialHe: ['לוויתן'] }] } }))
  await page.goto('/studio')
  return { state, sent, engine }
}
const swipe = async (page: Page, selector: string, dx: number) => {
  await page.locator(selector).scrollIntoViewIfNeeded()
  const box = (await page.locator(selector).boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 5 }); await page.mouse.up()
}

test('08-33/34/38: the studio opens on what waits for approval; yes makes the same record a draft, undo takes it back', async ({ page }) => {
  const { state, sent } = await studio(page)
  await expect(page.locator('[data-queue=products]')).toContainText('5')
  await expect(page.locator('[data-queue=products]')).toContainText('2 גופי תאורה')
  await expect(page.locator('[data-queue=collections]')).toContainText('2')
  await expect(page.locator('[data-engine=done]')).toContainText('900')
  expect(await page.locator('.pd-studio').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
  await shot(page, 'home')
  await page.locator('[data-queue=collections]').click()
  const card = page.locator('[data-proposal]')
  await expect(card).toContainText('Woodland Whispers')
  await expect(card.getByRole('button', { name: 'אוהבת', exact: true })).toBeInViewport()
  await expect(card.getByRole('button', { name: 'לא אוהבת', exact: true })).toBeInViewport()
  await expect(card).toContainText('הסטודיו לומד מזה')
  await shot(page, 'proposal')
  await card.getByText('פירוט ועריכה').click()
  await card.getByLabel('שם בעברית').fill('לחישות ביער')
  await card.getByRole('button', { name: 'אוהבת', exact: true }).click()
  await expect.poll(() => state.workspace.boards.length).toBe(2)
  const made = state.workspace.boards[0]
  expect(made).toMatchObject({ id: '11111111-aaaa-4aaa-8aaa-111111111111', name: 'לחישות ביער', nameEn: 'Woodland Whispers', topic: 'חיות יער', wallLayout: 'PD-W04', options: [{ id: '4', approved: false }] })
  expect(made.pieces.map((x: any) => x.id)).toEqual(['1', '2', '3', '5'])
  expect(made.draft).toBeUndefined()
  await page.getByRole('button', { name: 'בטל', exact: true }).click()
  await expect.poll(() => state.workspace.boards.length).toBe(1)
  // Left is no, right is yes.
  await swipe(page, '.st-review-swipe', -120)
  await expect.poll(() => sent.at(-1)?.body.decision).toBe('rejected')
  await expect(card).toContainText('Bunny Meadow')
  await page.getByRole('button', { name: /^לא אהבת/ }).click()
  await page.getByRole('button', { name: 'החזרה לתור' }).click()
  await expect.poll(() => sent.at(-1)?.body.decision).toBe('waiting')
})

test('08-26/30: products the studio found are decided with yes, no and maybe, by swipe or button, with undo and a reason', async ({ page }) => {
  const { state } = await studio(page)
  await page.locator('[data-queue=products]').click()
  const card = page.locator('.db-card')
  await expect(card).toContainText('מנורת פשתן תלויה')
  await expect(card.locator('[data-suggested]')).toContainText('מתאים לקונספט')
  await expect(card.locator('.actions')).toBeInViewport()
  await shot(page, 'product')
  await swipe(page, '.st-review-swipe', 120)
  await expect.poll(() => state.workspace.reviews['1']?.status).toBe('approved')
  expect(state.workspace.reviews['1']).toMatchObject({ category: 'מנורה', ageTags: '0-2', genderTags: 'girl', styleTags: 'Nordic', materialTags: 'פשתן' })
  await expect(card).toContainText('שטיח עופר עגול')
  await page.locator('.actions').getByRole('button', { name: 'לא אוהבת', exact: true }).click()
  await page.getByRole('button', { name: 'לא בשפת Petite Dreams' }).click()
  await expect.poll(() => state.workspace.reviews['2']).toMatchObject({ status: 'rejected', reason: 'לא בשפת Petite Dreams' })
  await page.getByRole('button', { name: 'בטל', exact: true }).click()
  await expect.poll(() => state.workspace.reviews['2']).toBeUndefined()
  await page.locator('.actions').getByRole('button', { name: 'אולי', exact: true }).click()
  await expect.poll(() => Object.values(state.workspace.reviews).filter((x: any) => x.status === 'maybe').length).toBe(1)
})

test('08: choosing a world shows topics and directions at once; connections/credits and partial search badges are visible', async ({ page }) => {
  const { state, sent } = await studio(page)
  await expect(page.locator('[data-connections]')).toContainText('ScrapingBee: נגמרו הקרדיטים')
  await expect(page.locator('[data-engine] [role=alert]')).toContainText('ScrapingBee')
  await page.getByRole('button', { name: /הפעלה ל־6/ }).click()
  await expect(page.locator('[data-engine=running]')).toBeVisible()
  await expect.poll(() => sent.some((x) => x.url.endsWith('/run'))).toBe(true)
  await page.getByRole('button', { name: 'השהיה' }).click()
  await expect(page.locator('[data-engine=paused]')).toBeVisible()
  await page.locator('.studio-links').getByRole('button', { name: 'חבילה חדשה' }).click()
  await expect.poll(() => state.workspace.boards.length).toBe(2)
  await page.getByLabel('עולם תוכן').selectOption('עולם החיות')
  // Three design directions appear immediately on choosing a world, without clicking a subtopic first.
  await expect(page.locator('[data-direction]')).toHaveCount(3)
  await shot(page, 'directions')
  await page.locator('[data-direction=Nordic]').click()
  await expect.poll(() => state.workspace.boards[0]).toMatchObject({ topic: 'חיות יער', style: 'Nordic', name: 'לחישות היער', nameEn: 'Woodland Whispers', wallLayout: 'PD-W04' })
  expect(state.workspace.boards).toHaveLength(2)
  // Partial matches from AliExpress search are clearly marked.
  await page.locator('nav[aria-label="כלי עיצוב"]').getByRole('button', { name: 'ספרייה' }).click()
  await page.locator('.db-utility').getByRole('button', { name: 'חיפוש AI' }).click()
  await page.getByPlaceholder('לדוגמה, מנורת עץ טבעי לחדר תינוקות').fill('מנורת בד תלויה לוויתן')
  await page.getByRole('button', { name: 'חיפוש ב־AliExpress' }).click()
  await expect(page.locator('[data-partial]')).toContainText('התאמה חלקית · חסר: לוויתן')
})
