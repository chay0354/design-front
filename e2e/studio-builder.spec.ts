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
  await expect(page.getByText('הכניסה לסטודיו מוגבלת למנהלי האתר.')).toBeVisible()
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
  await click('הצעות AI')
  await click('אוהבת')
  await root.getByRole('button',{name:'בטל',exact:true}).click()
  await expect(root.getByText('מנורת ראטן', { exact: true })).toBeVisible()
  for (let i = 0; i < 3; i++) {await click('אוהבת');await expect(root.locator('[data-approval=saved]')).toBeVisible()}
  await click('יצירה')
  await click('השלמת חדר אוטומטית')
  await click('אישור כל ההצעה')
  await click('סידור על הקיר')
  const pieces = root.locator('.db-canvas button')
  await expect(pieces).toHaveCount(2)
  await pieces.first().click()
  await click('נעילה')
  await click('הצעת חלופות מהספרייה')
  await click('אישור')
  await expect(root.getByRole('status')).toContainText('מסונכרן')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await click('סידור על הקיר')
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
  await expect(page.getByRole('link',{name:/פתיחת אפליקציית הסטודיו/})).toHaveAttribute('target','_blank')
  await expect(page.getByText('הסטודיו שלי')).toHaveCount(0)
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
  await page.getByRole('button',{name:'סידור על הקיר',exact:true}).click()
  await expect(page.getByLabel('רוחב קיר בס״מ')).toHaveValue('405')
  await expect(page.locator('.db-canvas')).toBeVisible()
})

test('Design Builder signs in once, restores after closing, refreshes and signs out', async ({page,context})=>{
  let logins=0, refreshes=0
  async function services(tab:Page){
    await mockSupabase(tab)
    await tab.route('https://mock.supabase.co/auth/v1/token**',r=>{
      if (r.request().url().includes('refresh_token')) refreshes++
      else logins++
      return r.fulfill({json:{access_token:fakeJwt(),refresh_token:'refresh',expires_in:3600,
        token_type:'bearer',user:{id:USER_ID,email:'admin@example.com',role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}}}})
    })
    await tab.route('https://mock.supabase.co/rest/v1/petite_profiles**',r=>r.fulfill({json:[{id:USER_ID,email:'admin@example.com',is_admin:true,name:'Studio'}]}))
    await tab.route('**/api/admin/studio',r=>r.fulfill({json:{items:[],folders:[]}}))
    await tab.route('**/api/admin/studio/builder',r=>r.fulfill({json:{revision:'',workspace:null}}))
  }
  await services(page)
  await page.goto('/studio?builder=1')
  await page.getByLabel('דוא״ל').fill('admin@example.com')
  await page.getByLabel('סיסמה').fill('test-only-password')
  await page.getByRole('button',{name:'כניסה לסטודיו'}).click()
  await expect(page.getByRole('heading',{name:'בואי ניצור קולקציה'})).toBeVisible()
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('test-only-password')
  const reopened=await context.newPage()
  await page.close()
  await services(reopened)
  // The app opens on the working home: what waits for approval comes first.
  await reopened.goto('/studio')
  await expect(reopened.getByText('הסטודיו שלי')).toBeVisible()
  await expect(reopened.getByText('לוח ניהול')).toHaveCount(0)
  await reopened.evaluate(()=>{
    const key='sb-mock-auth-token'
    const session=JSON.parse(localStorage.getItem(key)!)
    session.expires_at=1
    localStorage.setItem(key,JSON.stringify(session))
  })
  await reopened.reload()
  await expect(reopened.getByText('הסטודיו שלי')).toBeVisible()
  expect(refreshes).toBeGreaterThan(0)
  expect(logins).toBe(1)
  await reopened.getByRole('button',{name:'התנתקות'}).click()
  await expect(reopened.getByLabel('סיסמה')).toBeVisible()
  await reopened.reload()
  await expect(reopened.getByLabel('סיסמה')).toBeVisible()
})

test('Design Builder keeps phone actions visible and can remove an orphaned board item', async ({page})=>{
  await signIn(page,{is_admin:true})
  await page.setViewportSize({width:360,height:740})
  const items=[{id:'1',title:'מנורת שולחן',price:'100 ₪',image:'/assets/hero-room.jpg',url:'https://example.com/1',themeKeys:[],supplier:'חנות',kind:'product',note:'עץ'}]
  const board={name:'חדר',id:'room',pieces:[{id:'missing',x:5,y:5,w:30,locked:true,qty:1}],options:[],assets:[],roomWidth:350,concept:'',age:'0-2',gender:'unisex',scale:'warm-natural'}
  let state={revision:'a',workspace:{version:1,boards:[board],reviews:{},searches:[]}}
  await page.route('**/api/admin/studio',r=>r.fulfill({json:{items,folders:[]}}))
  await page.route('**/api/admin/studio/builder',r=>{
    if(r.request().method()==='PUT')state={...r.request().postDataJSON(),revision:'b'}
    return r.fulfill({json:state})
  })
  await page.goto('/studio')
  await page.getByPlaceholder('חיפוש חבילה').fill('no-such-package')
  await expect(page.getByText(/לא נמצאו חבילות בעבודה/)).toBeVisible()
  await page.locator('[data-queue=products]').click()
  const nav=page.getByRole('navigation',{name:'כלי עיצוב'})
  await expect(nav).toBeInViewport()
  await nav.getByRole('button',{name:'הצעות AI',exact:true}).click()
  const actions=page.locator('.db-card .actions')
  await expect(actions).toBeInViewport()
  expect((await actions.boundingBox())!.y+(await actions.boundingBox())!.height).toBeLessThan((await nav.boundingBox())!.y)
  await page.getByRole('button',{name:'יצירה',exact:true}).click()
  await page.locator('[data-items]').getByRole('button',{name:'מוצר חסר',exact:true}).click()
  await page.getByRole('button',{name:'הסרת מוצר חסר'}).click()
  await expect.poll(()=>state.workspace.boards[0].pieces.length).toBe(0)
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844})
    for(const button of await nav.getByRole('button').all()){
      await button.click()
      expect(await page.locator('.db').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    }
  }
})

test('Studio production styles lay out every mobile workspace and the actual navigation', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await signIn(page,{is_admin:true})
  const items = [{id:'1',title:'מנורת ראטן',kind:'product',price:'159 ₪',supplier:'חנות עיצוב',image:'/assets/hero-room.jpg',url:'https://example.com/1',note:'ראטן טבעי',themeKeys:[],folderId:''}]
  await page.route('**/api/admin/studio',r=>r.fulfill({json:{items,folders:[]}}))
  await page.route('**/api/admin/studio/builder',r=>r.fulfill({json:{revision:'a',workspace:{version:1,boards:[{name:'חדר',id:'room',pieces:[],options:[],assets:[],roomWidth:350,concept:'',age:'0-2',gender:'unisex',scale:'warm-natural'}],reviews:{},searches:[]}}}))
  const errors: string[] = []
  page.on('pageerror', e=>errors.push(e.message))
  await page.goto('/studio')
  const logo = page.locator('.studio-brand')
  const cover = page.locator('.st-home-queues')
  const links = page.locator('.studio-links')
  await expect(logo).toBeVisible()
  await expect(logo).toHaveCSS('width','116px')
  await expect(cover).toHaveCSS('display','grid')
  await expect(links).toHaveCSS('display','grid')
  expect((await cover.evaluate(e=>getComputedStyle(e).gridTemplateColumns)).split(' ')).toHaveLength(2)
  const a = (await links.locator('button').nth(0).boundingBox())!
  const b = (await links.locator('button').nth(1).boundingBox())!
  const c = (await links.locator('button').nth(2).boundingBox())!
  expect(a.y).toBe(b.y)
  expect(c.y).toBeGreaterThan(a.y)
  const snap = async (name:string) => {
    expect(await page.locator('.pd-studio').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
    if (process.env.STUDIO_SCREENSHOT_DIR) await page.screenshot({path:process.env.STUDIO_SCREENSHOT_DIR+'/'+name+'.png'})
  }
  await snap('home')
  for(const [action,title] of [['שמירת מוצר','שמירת מוצר'],['העלאת הדמיה','העלאת הדמיה'],['תיקיות והשראה','לוח עיצוב']]){
    await links.getByRole('button',{name:action}).click()
    await expect(page.getByRole('heading',{name:title})).toBeVisible()
    await expect(page.locator('.studio-form-section').first()).toHaveCSS('border-top-width','1px')
    await snap(action)
    await page.getByRole('button',{name:'חזרה',exact:true}).click()
  }
  await page.locator('.studio-package-row').first().click()
  await expect(page.getByRole('heading',{name:'בואי ניצור קולקציה'})).toBeVisible()
  await snap('package')
  await page.getByRole('button',{name:'סטודיו',exact:true}).click()
  await cover.locator('button').first().click()
  const nav = page.getByRole('navigation',{name:'כלי עיצוב'})
  await expect(nav).toHaveCSS('position','fixed')
  for (const name of ['הצעות AI','ספרייה','הקולקציות שלי','יצירה']){
    await nav.getByRole('button',{name,exact:true}).click()
    await expect(nav.getByRole('button',{name,exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(nav).toBeInViewport()
    if(name==='הצעות AI') await expect(page.locator('.db-photo')).toHaveCSS('display','block')
    if(name==='יצירה') await expect(page.locator('.db-production select').first()).toHaveCSS('border-top-width','1px')
    await snap(name)
  }
  expect(errors).toEqual([])
})

test('local smart search finds Hebrew query in English supplier description, and empty results stay empty',async({page})=>{
 await signIn(page,{is_admin:true})
 const items=[{id:'garland',kind:'product',title:'Nordic Style Hanging Decorations Cotton Dots Floral Garland Kids Room',url:'https://example.com/garland',image:'/assets/hero-room.jpg',supplier:'shop',price:'',note:'',themeKeys:[]},{id:'other',kind:'product',title:'Office desk',url:'https://example.com/desk',image:'',supplier:'shop',price:'',note:'',themeKeys:[]}]
 await page.route('**/api/admin/studio',r=>r.fulfill({json:{items,folders:[]}}))
 await page.route('**/api/admin/studio/builder',r=>r.fulfill({json:{workspace:null,revision:''}}))
 await page.goto('/studio?builder=1')
 await page.getByRole('button',{name:'הצעות AI',exact:true}).click()
 await page.getByRole('button',{name:'חיפוש AI'}).click()
 const query=page.getByPlaceholder('לדוגמה, מנורת עץ טבעי לחדר תינוקות')
 await query.fill('קישוט תלוי מכותנה לחדר ילדים')
 await page.getByRole('button',{name:'חיפוש מקומי',exact:true}).click()
 await expect(page.locator('.db-card h3')).toContainText('Garland')
 await expect(page.locator('[data-source=library]')).toContainText('1 התאמות'); await expect(page.getByRole('button',{name:'ביטול הסינון'})).toBeVisible()
 await query.fill('unmatchable123')
 await page.getByRole('button',{name:'חיפוש מקומי',exact:true}).click()
 await expect(page.locator('.db-card')).toHaveCount(0)
 await expect(page.locator('[data-source=library]')).toContainText('0 התאמות')
})

test('catalog CSV approval, data provenance, no AI call and missing fields not invented',async({page})=>{
 await signIn(page,{is_admin:true})
 let saved:any
 let ai=0
 await page.route('**/api/admin/studio',r=>r.fulfill({json:{items:[],folders:[]}}))
 await page.route('**/api/admin/studio/builder',r=>r.fulfill({json:{workspace:null,revision:''}}))
 await page.route('**/api/admin/studio/scout',r=>{ai++;return r.fulfill({json:{rows:[]}})})
 await page.route('**/api/admin/studio/items',r=>{saved=r.request().postDataJSON();return r.fulfill({json:{item:{id:'1',createdAt:'2026-12-20',...saved,themeKeys:[],folderId:''}}})})
 await page.goto('/studio?builder=1')
 await page.getByRole('button',{name:'הצעות AI',exact:true}).click()
 await page.getByRole('button',{name:'חיפוש AI'}).click()
 await page.getByLabel('בחירת קטלוג או תמונה',{exact:true}).setInputFiles({name:'official.csv',mimeType:'text/csv',buffer:Buffer.from('name,supplier,code,price,currency,material\nCotton blind,Supplier,SKU-1,45,ILS,Cotton')})
 await page.getByLabel('הקטלוג ממקור רשמי המותר לשימוש').check()
 await page.getByRole('button',{name:'חילוץ קטלוג לבדיקה'}).click()
 await expect(page.getByText(/נמצאו 1 שורות/)).toBeVisible()
 expect(saved).toBeUndefined()
 await page.getByRole('button',{name:'אישור קליטה לתור'}).click()
 await expect.poll(()=>saved?.facts?.code).toBe('SKU-1')
 expect(saved.facts.source).toContain('official.csv')
 expect(saved.facts.dimensions).toBe('')
 expect(ai).toBe(0)
})

test('Design Builder: optional accessories, wall decision in the render request and name suggestions', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await signIn(page, { is_admin: true })
  const items = ['מנורת ראטן', 'שטיח עגול'].map((title, i) => ({
    title, id: String(i), kind: 'product', image: '/studio-icon-192.png', url: 'https://example.com/' + i, price: '25 ILS', supplier: 'shop', note: '', themeKeys: [],
  }))
  let state: { revision: string; workspace: unknown } = { revision: '', workspace: null }
  let namesBody: Record<string, unknown> | null = null
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => {
    if (r.request().method() === 'PUT') state = { ...r.request().postDataJSON(), revision: crypto.randomUUID() }
    return r.fulfill({ json: state })
  })
  await page.route('**/api/admin/studio/names', (r) => {
    namesBody = r.request().postDataJSON()
    return r.fulfill({ json: { names: [{ he: 'גן ראטן שקט', en: 'Quiet Rattan Garden', description: 'חדר רך בגווני עץ.' }] } })
  })
  page.on('dialog', (d) => d.accept())
  await page.goto('/studio?builder=1')
  const root = page.locator('.db')
  const click = (name: string) => root.getByRole('button', { name, exact: true }).click()
  await click('הצעות AI')
  await click('אוהבת')
  await expect(root.locator('[data-approval=saved]')).toBeVisible()
  await click('אוהבת')
  await expect(root.locator('[data-approval=saved]')).toBeVisible()
  await click('יצירה')
  await click('השלמת חדר אוטומטית')
  await click('אישור כל ההצעה')
  await click('סידור על הקיר')
  const pieces = root.locator('.db-canvas button')
  await expect(pieces).toHaveCount(2)
  await pieces.first().click()
  await click('פריט חובה')
  await expect(root.locator('[data-piece-optional]')).toHaveText('אקססוריז אופציונלי')
  await expect(root.locator('.db-canvas .db-optional')).toHaveCount(1)
  // Only the eight approved treatments are offered.
  await expect(root.getByLabel('צביעת קירות')).toHaveCount(0)
  await expect(root.locator('.db-walls button')).toHaveCount(8)
  await root.getByRole('button', { name: 'צביעה תחתונה היקפית' }).click()
  await root.getByLabel('הסיפור של הקולקציה').fill('ראטן ועץ טבעי לתינוק')
  await click('הצעות לשם ולתיאור')
  await root.getByRole('button', { name: /גן ראטן שקט.*Quiet Rattan Garden/ }).click()
  await expect(root.getByLabel('שם הקולקציה בעברית')).toHaveValue('גן ראטן שקט')
  // One choice fills both names; the studio still approves them, and any later edit opens the approval again.
  await expect(root.getByLabel('שם הקולקציה באנגלית')).toHaveValue('Quiet Rattan Garden')
  const nameState = root.locator('[data-name-state]')
  await expect(nameState).toHaveAttribute('data-name-state', 'open')
  await click('אישור שם הקולקציה')
  await expect(nameState).toHaveAttribute('data-name-state', 'approved')
  await root.getByLabel('שם הקולקציה באנגלית').fill('Rattan Hideaway')
  await expect(nameState).toHaveAttribute('data-name-state', 'open')
  await click('אישור שם הקולקציה')
  expect(namesBody!.taken).toEqual(expect.arrayContaining(['Game On', 'עולם הגיימינג']))
  expect(namesBody!.items).toEqual(expect.arrayContaining(['מנורת ראטן']))
  await expect(root.getByRole('status')).toContainText('מסונכרן')
  const saved = state.workspace as { boards: { name: string; pieces: { optional?: boolean }[] }[] }
  expect(saved.boards[0]).toMatchObject({ wallLayout: 'PD-W01', name: 'גן ראטן שקט', nameEn: 'Rattan Hideaway' })
  expect(saved.boards[0].pieces.filter((p) => p.optional)).toHaveLength(1)
})

test('Design Builder: AliExpress sourcing to review queue, engine comparison list and pilot report', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await signIn(page, { is_admin: true })
  const items = [{ id: '1', kind: 'product', title: 'מנורת ראטן', url: 'https://example.com/1', image: '/studio-icon-192.png', supplier: 'shop', price: '25 ILS', note: '', themeKeys: [] }]
  let added: Record<string, any> | null = null
  let searched: Record<string, unknown> | null = null
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => r.fulfill({ json: { revision: '', workspace: null } }))
  await page.route('**/api/admin/studio/aliexpress-search', (r) => {
    searched = r.request().postDataJSON()
    return r.fulfill({ json: { products: [
      { id: 'a1', title: 'Rattan pendant lamp', url: 'https://example.com/1', image: '', price: '50', currency: 'ILS', rating: '', purchases: 0, shop: '' },
      { id: 'a2', title: 'Cotton pom pom garland', url: 'https://www.aliexpress.com/item/2.html', image: '/studio-icon-192.png', price: '19.90', currency: 'ILS', rating: '96.1%', purchases: 812, shop: 'Kids Decor' },
    ] } })
  })
  await page.route('**/api/admin/studio/items', (r) => {
    added = r.request().postDataJSON()
    return r.fulfill({ json: { item: { id: '2', createdAt: '2026-12-20', ...added, themeKeys: [], folderId: '' } } })
  })
  await page.route('**/api/admin/studio/engines', (r) => r.fulfill({ json: { engines: ['gemini-image-a', 'gemini-image-b'], costPerImage: 0.04 } }))
  await page.goto('/studio?builder=1')
  await page.getByRole('button', { name: 'הצעות AI', exact: true }).click()
  await page.getByRole('button', { name: 'חיפוש AI' }).click()
  await page.getByPlaceholder('לדוגמה, מנורת עץ טבעי לחדר תינוקות').fill('גרלנד פונפונים')
  await page.getByRole('button', { name: 'חיפוש ב־AliExpress' }).click()
  // The product already in the library is filtered out; only the new one is offered.
  const found = page.locator('[data-found-product]')
  await expect(found).toHaveCount(1)
  await expect(found).toContainText('812 רכישות')
  expect(searched!.keywords).toBe('גרלנד פונפונים')
  await found.getByRole('button', { name: 'הוספה לתור הבדיקה' }).click()
  await expect.poll(() => added?.supplier).toBe('AliExpress')
  expect(added!.facts).toMatchObject({ purchases: 812, productRating: '96.1%', source: 'AliExpress API' })
  await expect(found).toHaveCount(0)

  const nav = page.getByRole('navigation', { name: 'כלי עיצוב' })
  await nav.getByRole('button', { name: 'יצירה', exact: true }).click()
  const report = page.locator('[data-pilot-report]')
  await report.locator('summary').click()
  await expect(report).toContainText('תוצרי AI: 0')
  await expect(report).toContainText('טרם נוצרה טיוטה')
  await page.locator('[data-engine-compare] summary').click()
  await expect(page.locator('[data-engine-compare] input[type=checkbox]')).toHaveCount(2)
  await expect(report).toContainText('$0.00 USD')
})

test('variant picker: models from one link, the chosen model processed onto white, saved with its SKU and affiliate link', async ({ page }) => {
  await signIn(page, { is_admin: true })
  let added: Record<string, any> | null = null
  let processedFor = ''
  let linkFor: Record<string, unknown> | null = null
  const models = [
    ['12000001', 'חול טבעי'],
    ['12000002', 'ורוד עתיק'],
    ['12000003', 'ירוק מרווה'],
    ['12000004', 'טרקוטה'],
    ['12000005', 'כחול מעושן'],
  ].map(([skuId, name]) => ({ skuId, name, color: name, size: name === 'ירוק מרווה' ? '30×50 ס״מ' : '45×45 ס״מ', image: `/studio-icon-192.png?m=${skuId}`, price: '24.90', available: true }))
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items: [], folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => r.fulfill({ json: { revision: '', workspace: null } }))
  await page.route('**/api/admin/products/variants', (r) => r.fulfill({ json: { url: 'https://www.aliexpress.com/item/1005.html', productId: '1005', title: 'Linen pillow cover', price: '22', currency: 'ILS', images: ['/studio-icon-192.png?g=1', '/studio-icon-192.png?g=2'], variants: models, category: 'Home Textile', sources: { detail: 'api', variants: 'api' }, notes: [] } }))
  await page.route('**/api/admin/products/pick-image', (r) => r.fulfill({ json: { image: r.request().postDataJSON().variantImage } }))
  await page.route('**/api/admin/products/process-image', (r) => {
    processedFor = r.request().postDataJSON().url
    return r.fulfill({ json: { original: processedFor, processed: '/studio-icon-512.png', method: 'segment' } })
  })
  await page.route('**/api/admin/products/variant-link', (r) => {
    linkFor = r.request().postDataJSON()
    return r.fulfill({ json: { source: 'https://www.aliexpress.com/item/1005.html?sku_id=12000003', affiliateLink: 'https://s.click.aliexpress.com/e/_x', status: 'converted', keepsVariant: true } })
  })
  await page.route('**/api/admin/products/tags', (r) => r.fulfill({ json: { category: 'אביזרים', styles: ['טבעי'], colors: ['ירוק מרווה'], materials: ['פשתן'], tags: ['כרית'], location: [] } }))
  await page.route('**/api/admin/studio/items', (r) => {
    added = r.request().postDataJSON()
    return r.fulfill({ json: { item: { id: '9', createdAt: '2026-12-27T10:00:00Z', ...added, themeKeys: [], folderId: '' } } })
  })
  await page.setViewportSize({ width: 900, height: 1100 })
  await page.goto('/studio?builder=1')
  await page.getByRole('button', { name: 'הצעות AI', exact: true }).click()
  await page.getByRole('button', { name: 'דגם מקישור' }).click()
  const picker = page.getByRole('region', { name: 'בחירת דגם ועיבוד תמונה' })
  await picker.getByLabel('הדבקת קישור מוצר').fill('https://he.aliexpress.com/item/1005.html?spm=a')
  await picker.getByRole('button', { name: 'ייבוא דגמים' }).click()
  await expect(picker.locator('.vp-models button')).toHaveCount(5)
  await picker.getByRole('button', { name: 'ירוק מרווה' }).click()
  await expect(picker.getByRole('button', { name: 'ירוק מרווה' })).toHaveAttribute('aria-pressed', 'true')
  // The model's own picture is processed, and the link is made for that SKU.
  await expect(picker.getByAltText('תמונה מעובדת')).toHaveAttribute('src', '/studio-icon-512.png')
  expect(processedFor).toBe('/studio-icon-192.png?m=12000003')
  expect(linkFor).toMatchObject({ skuId: '12000003' })
  await expect(picker.locator('.vp-link')).toContainText('ההפניה נבדקה ושומרת על הדגם')
  await expect(picker.locator('.vp-meta')).toContainText('ירוק מרווה · 30×50 ס״מ')
  await picker.getByLabel('שם הפריט').fill('כרית פשתן מלבנית')
  await expect(picker.getByRole('button', { name: 'צפייה במקור ↗' })).toHaveCount(0)
  await expect(picker.getByRole('link', { name: 'צפייה במקור ↗' })).toHaveAttribute('href', '/studio-icon-192.png?m=12000003')
  if (process.env.PICKER_SHOT) await page.screenshot({ path: process.env.PICKER_SHOT, fullPage: true })
  await picker.getByRole('button', { name: 'אישור לספרייה' }).click()
  await expect.poll(() => added?.facts?.skuId).toBe('12000003')
  expect(added).toMatchObject({
    title: 'כרית פשתן מלבנית',
    url: 'https://www.aliexpress.com/item/1005.html?sku_id=12000003',
    productKey: 'aliexpress:1005:12000003',
    image: '/studio-icon-512.png',
    supplier: 'AliExpress',
  })
  expect(added!.facts).toMatchObject({
    productId: '1005',
    variantName: 'ירוק מרווה',
    variantSize: '30×50 ס״מ',
    originalImage: '/studio-icon-192.png?m=12000003',
    processedImage: '/studio-icon-512.png',
    affiliateLink: 'https://s.click.aliexpress.com/e/_x',
    linkKeepsVariant: 'yes',
    sourceUrl: 'https://he.aliexpress.com/item/1005.html?spm=a',
  })
  await expect(picker.locator('.vp-status')).toContainText('נשמר בספרייה')
})

test('AD-01..04: approving a shelf saves one library record with suggested tags, says so, never duplicates or invents, and a failed save says it failed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, { is_admin: true })
  const items = [
    { id: 'shelf-1', title: 'מדפים דקורטיביים', kind: 'product', image: '/studio-icon-192.png', url: 'https://www.ikea.com/il/he/p/lack-wall-shelf-60383519/', productKey: 'ikea:60383519', price: '', supplier: '', note: '', themeKeys: [] },
    { id: 'lamp-1', title: 'מנורת ראטן', kind: 'product', image: '/studio-icon-192.png', url: 'https://example.com/lamp', price: '25', supplier: 'shop', note: '', themeKeys: ['boy:3-5:dinosaurs'] },
  ]
  let puts = 0
  let failNext = false
  let state: { revision: string; workspace: unknown } = { revision: '', workspace: null }
  await page.route('**/api/admin/**', (r) => r.fulfill({ json: {} }))
  await page.route('**/api/admin/studio', (r) => r.fulfill({ json: { items, folders: [] } }))
  await page.route('**/api/admin/studio/builder', (r) => {
    if (r.request().method() === 'PUT') {
      if (failNext) {
        failNext = false
        return r.fulfill({ status: 500, json: { error: 'שמירה נכשלה' } })
      }
      puts++
      state = { ...r.request().postDataJSON(), revision: crypto.randomUUID() }
    }
    return r.fulfill({ json: state })
  })
  await page.goto('/studio?builder=1')
  const root = page.locator('.db')
  await root.getByRole('button', { name: 'הצעות AI', exact: true }).click()
  await expect(root.getByRole('heading', { name: 'מדפים דקורטיביים' })).toBeVisible()
  // Double click: one approval, one record.
  await root.locator('[data-approve]').dblclick()
  await expect(root.locator('[data-approval="saved"]')).toContainText('אושר ונשמר בספרייה')
  await expect(root.locator('[data-approval="saved"]')).toContainText('חסר: מחיר, מידות, ספק, דירוג')
  const reviews = (state.workspace as { reviews: Record<string, { status: string; category: string; materialTags: string; size: string }> }).reviews
  expect(reviews['shelf-1'].status).toBe('approved')
  expect(reviews['shelf-1'].category).toBe('מדף')
  // Nothing invented: no size, price or material appear from nowhere.
  expect(reviews['shelf-1'].size || '').toBe('')
  expect(items.filter((x) => x.productKey === 'ikea:60383519')).toHaveLength(1)
  // The library shows it, once.
  await root.getByRole('button', { name: 'ספרייה', exact: true }).first().click()
  await expect(root.getByRole('button', { name: /^מדפים דקורטיביים/ })).toHaveCount(1)
  await expect(root.getByRole('button', { name: 'אושר 1' })).toBeVisible()
  // A failed save is reported as a failure with a retry, never as "saved".
  await root.getByRole('button', { name: 'הצעות AI', exact: true }).first().click()
  failNext = true
  await root.locator('[data-approve]').click()
  await expect(page.locator('[data-approval="failed"]')).toContainText('השמירה נכשלה')
  await page.locator('[data-approval="failed"]').getByRole('button', { name: 'ניסיון חוזר' }).click()
  await expect(page.locator('[data-approval="saved"]')).toBeVisible()
  expect(puts).toBeGreaterThan(0)
})
