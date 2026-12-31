import { test, expect } from '@playwright/test'
import { TERMS_SECTIONS } from '../src/data/legal'

const cases = [
  { name:'RNEW-LEGAL-01', pageName:'terms', title:'תקנון ותנאי שימוש', count:TERMS_SECTIONS.length+2, email:'studio' },
  { name:'RNEW-LEGAL-02', pageName:'privacy', title:'מדיניות פרטיות', count:10, email:'privacy' },
]

for (const width of [390, 1280]) {
  for (const { name, pageName, title, count, email } of cases) {
    test(name + ' at ' + width, async ({page}, info) => {
      await page.setViewportSize({width, height:844})
      await page.addInitScript(() => localStorage.setItem('pd_cookie_consent', 'accepted'))
      await page.route('**/api/**', route => route.fulfill({json:{}}))
      await page.route('https://mock.supabase.co/rest/v1/**', route => route.fulfill({json:[]}))
      await page.goto('/'+pageName)
      const main = page.locator('[data-legal="'+pageName+'"]')
      await expect(main.getByRole('heading',{level:1})).toHaveText(title)
      const titles = main.getByRole('heading',{level:2})
      await expect(titles).toHaveCount(count)
      const summary = main.locator('summary')
      const nav = main.getByRole('navigation',{name:'תוכן עניינים'})
      await expect(nav).toBeHidden()
      await page.screenshot({path:info.outputPath('start.png')})
      await summary.press('Enter')
      await expect(nav.getByRole('link')).toHaveCount(count)
      await page.screenshot({path:info.outputPath('contents.png')})
      const header = page.getByRole('banner').first()
      for (let i=0; i<count; i++) {
        if (i) await summary.click()
        const link = nav.getByRole('link').nth(i)
        const heading = titles.nth(i)
        await expect(link).toHaveText((await heading.innerText()).trim())
        await link.click()
        await expect(nav).toBeHidden()
        await expect(heading).toBeFocused()
        await expect(heading).toBeInViewport()
        const bottom = await header.evaluate(el => el.getBoundingClientRect().bottom)
        await expect.poll(() => heading.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bottom)
        await expect(heading).toHaveCSS('border-bottom-width','1px')
        await expect(heading).toHaveCSS('border-bottom-color','rgb(200, 187, 171)')
        await expect(heading).toHaveCSS('text-align','right')
        await expect(heading).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
        if (i===Math.floor(count/2)) await page.screenshot({path:info.outputPath('section.png')})
      }
      await expect(main.locator('a[href="mailto:'+email+'@petite-dreams.com"]').first()).toBeVisible()
      expect(await main.evaluate(el => el.scrollWidth<=el.clientWidth)).toBe(true)
      await page.screenshot({path:info.outputPath('end.png')})
      await page.goBack()
      await expect(titles.nth(count-2)).toBeFocused()
      await page.reload()
      await expect(titles.nth(count-2)).toBeFocused()
    })
  }
}
