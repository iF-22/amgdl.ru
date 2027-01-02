import { test, expect } from '@playwright/test'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:720}})

async function swipe(page, target, dx, dy=0, cancel=false) {
  const cdp = await page.context().newCDPSession(page)
  const box = await target.boundingBox()
  const touch = (type,t)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:t===undefined ? [] : [{
    x:box.x+box.width/2+dx*t, y:box.y+box.height/2+dy*t
  }]})
  await touch('touchStart',0)
  for (let i=1;i<=5;i++) await touch('touchMove',i/5)
  await touch(cancel?'touchCancel':'touchEnd')
  await cdp.detach()
}

test('свайп листает ровно одну неделю и сохраняет выбранный день',async({page})=>{
  await page.goto(site+'/#demo')
  const heading = page.locator('.calendar h2')
  const days = page.locator('.week button')
  await expect(heading).toHaveText('Эта неделя')
  const initial = await days.allTextContents()
  const arrow = title=>page.getByRole('button',{name:title,exact:true})
  await arrow('Следующая неделя').tap()
  const next = await days.allTextContents()
  await arrow('Предыдущая неделя').tap()
  await swipe(page,days.nth(5),-179,17)
  await expect(days).toHaveText(next)
  await expect(page.locator('.week [aria-pressed=true]')).toHaveCount(0)
  await expect(page.locator('h1')).toHaveText('Сегодня')
  await swipe(page,heading,130)
  await expect(days).toHaveText(initial)
  await expect(page.locator('.week [aria-current=date]')).toHaveAttribute('aria-pressed','true')
  await page.emulateMedia({reducedMotion:'reduce'})
  await swipe(page,days.nth(1),122)
  await expect(heading).not.toHaveText('Эта неделя')
  await days.nth(2).tap()
  await expect(days.nth(2)).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('h1')).not.toHaveText('Сегодня')
})

test('короткий и отменённый жесты не листают неделю, вертикальный прокручивает страницу',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  const day = page.locator('.week button').nth(3)
  await day.scrollIntoViewIfNeeded()
  await swipe(page,day,-24)
  await swipe(page,day,95,0,true)
  await expect(page.locator('.calendar h2')).toHaveText('Эта неделя')
  await expect(page.locator('.week [aria-current=date]')).toHaveAttribute('aria-pressed','true')
  const scroll = await page.evaluate(()=>scrollY)
  await swipe(page,day,-50,-144)
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(scroll)
  await expect(page.locator('.calendar h2')).toHaveText('Эта неделя')
  await expect(page.locator('.week [aria-current=date]')).toHaveAttribute('aria-pressed','true')
})
