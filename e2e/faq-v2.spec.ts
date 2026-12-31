import {test,expect} from '@playwright/test'

test.use({video:'on'})
test.describe('Prelaunch FAQ V2', () => {
  for (const width of [390,1280]) {
    test('RNEW-FAQ-01..04 at width '+width, async ({page},info) => {
      await page.setViewportSize({width,height:844})
      await page.addInitScript(()=>localStorage.setItem('pd_cookie_consent','accepted'))
      let active=false
      await page.route('**/api/**',r=>r.fulfill({json:{}}))
      await page.route('**/api/help/live',r=>r.fulfill({json:{ella:active,masterclass:active}}))
      await page.goto('/faq')
      const main=page.locator('[data-faq]')
      const titles=main.locator('[data-faq-section] h2')
      await expect(titles).toHaveCount(4)
      await expect(titles.first()).toBeVisible()
      for(const title of await titles.all()){
        await expect(title).toHaveCSS('text-align','center')
        await expect(title).toHaveCSS('background-color','rgb(234, 226, 214)')
        await expect(title).toHaveCSS('border-top-width','0px')
        await expect(title).toHaveCSS('box-shadow','none')
        await expect(title).toHaveCSS('border-radius','0px')
      }
      const rows=main.locator('button[aria-expanded]')
      await expect(rows).toHaveCount(20)
      await page.screenshot({path:info.outputPath('top.png')})
      const furniture=main.getByRole('button',{name:/צריך להחליף את הריהוט/})
      await expect(furniture).toContainText('+')
      await furniture.click()
      await expect(furniture).toContainText('−')
      const region=main.getByRole('region',{name:/צריך להחליף את הריהוט/})
      await expect(region).toContainText('בקרוב יעמוד לרשותכם')
      await expect(region).toContainText('הריהוט עצמו אינו כלול')
      await expect(region.getByRole('link')).toHaveCount(0)
      await furniture.click()
      await expect(region).toBeHidden()
      await main.getByRole('button',{name:/איך מממשים/}).click()
      await main.getByRole('button',{name:/איך מממשים/}).evaluate(el=>el.scrollIntoView({block:'center'}))
      await page.screenshot({path:info.outputPath('middle.png')})
      await page.locator('footer').last().scrollIntoViewIfNeeded()
      await page.screenshot({path:info.outputPath('bottom.png')})
      await main.getByRole('button',{name:/לשאול את/}).click()
      await expect(page.locator('[data-help-panel]')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('[data-help-panel]')).toBeHidden()
      for(const path of ['/terms','/privacy','/questionnaire']){
        const container=path==='/questionnaire'?main:page.locator('footer').last()
        await container.locator('a[href="'+path+'"]').click()
        await expect(page).toHaveURL(new RegExp(path+'$'))
        await page.goBack()
        await expect(main).toBeVisible()
      }
      active=true
      await page.reload()
      await expect(rows).toHaveCount(21)
      await furniture.click()
      await expect(region.getByRole('link')).toHaveAttribute('href','/account')
      await expect(region).not.toContainText('בקרוב')
      for(const row of await rows.all()){
        if(await row.getAttribute('aria-expanded')==='false')await row.click()
        await expect(row).toHaveAttribute('aria-expanded','true')
        expect(await main.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
      }
    })
  }
})
