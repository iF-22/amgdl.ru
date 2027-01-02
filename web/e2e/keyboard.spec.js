import { test, expect } from '@playwright/test'
import { stationary, docked } from './geometry.js'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
const tap = (page,name)=>page.getByRole('button',{name,exact:true}).tap()

// Playwright has no system keyboard. Exercise both resizing the document and
// panning/shrinking only the visual viewport, including intermediate frames.
async function keyboard(page, height, offsetTop) {
  if (offsetTop === undefined) {
    await page.setViewportSize({width:page.viewportSize().width,height})
  } else {
    await page.evaluate(({height,offsetTop})=>{
      const view = visualViewport
      const resized = height!==view.height
      Object.defineProperties(view,{height:{value:height,configurable:true},offsetTop:{value:offsetTop,configurable:true}})
      if (resized) view.dispatchEvent(new Event('resize'))
      view.dispatchEvent(new Event('scroll'))
    },{height,offsetTop})
  }
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
}

async function visible(field) {
  await expect(field).toBeFocused()
  await expect.poll(()=>field.evaluate(el=>{
    const rect = el.getBoundingClientRect()
    const view = visualViewport
    let top = view.offsetTop, bottom = top + view.height
    for (const selector of ['.item-fields','.modal']) {
      const box = el.closest(selector)?.getBoundingClientRect()
      if (box) {
        top = Math.max(top,box.top)
        bottom = Math.min(bottom,box.bottom)
      }
    }
    if (!el.closest('.modal')) bottom = Math.min(bottom,document.querySelector('nav').getBoundingClientRect().top)
    return Math.max(0,top-rect.top,rect.bottom-bottom)
  })).toBeLessThan(1)
}

// The system's field navigation does not necessarily scroll the form for us.
async function nextField(field) {
  await field.evaluate(el=>el.focus({preventScroll:true}))
  await visible(field)
}

for (const pan of [false,true]) {
  const mode = pan ? 'изменение видимой области' : 'изменение высоты страницы'
  test('клавиатура и переходы между видимыми полями цели · '+mode,async({page})=>{
    await page.goto(site+'/#demo')
    await page.locator('.tag').first().tap()
    const editor = page.locator('.item-form')
    const title = editor.getByLabel('Название цели')
    const target = editor.getByLabel('Цель',{exact:true})
    const unit = editor.getByLabel('Единица',{exact:true})
    const change = (height,offset=0)=>keyboard(page,height,pan ? offset : undefined)
    const background = await page.evaluate(()=>scrollY)
    await docked(page.locator('.modal'),'h2, input:not([aria-hidden=true],[type=hidden]), .control',async()=>{
      await title.tap()
      for (const height of [770,650,510,490]) await change(height)
      await visible(title)
      await target.tap()
      await change(520,25)
      await change(520,61)
      await visible(target)
      await target.fill('12,5')
      await target.press('Tab')
      await visible(unit)
      await change(490,38)
      await unit.fill('книг')
      await visible(unit)
      await nextField(title)
      await title.blur()
      for (const height of [540,680,844]) await change(height)
    })
    expect(await page.evaluate(()=>scrollY)).toBe(background)
    await expect(target).toHaveValue('12,5')
  })
}

test('после фокуса и вложенного календаря список остаётся на прежнем месте',async({page})=>{
  await page.setViewportSize({width:390,height:699})
  await page.goto(site+'/#demo')
  const add = page.getByRole('button',{name:'Добавить',exact:true})
  await expect(add).toBeVisible()
  await page.evaluate(async()=>{ await document.fonts.ready; window.scrollTo(0,120) })
  const original = await page.evaluate(()=>scrollY)
  expect(original).toBeGreaterThan(0)
  await stationary(add,null,async()=>{
    await add.tap()
    await page.getByLabel(/План на день/).tap()
    await keyboard(page,395)
    // Safari can scroll the document on focus even with overflow:hidden.
    await page.evaluate(()=>window.scrollBy(0,150))
    await page.getByRole('button',{name:/Дата начала/}).tap()
    await keyboard(page,699)
    await page.locator('.modal.picker .close').tap()
    await tap(page,'Отмена')
    await expect(page.locator('.modal')).toHaveCount(0)
  })
  expect(await page.evaluate(()=>scrollY)).toBe(original)
})

test('короткое окно и заметки следуют за клавиатурой без смещения полей внутри',async({page})=>{
  await page.goto(site+'/#demo')
  await tap(page,'0 из 10 страниц')
  const box = page.locator('.modal')
  await docked(box,'h2, [role=spinbutton], .primary',async()=>{
    const number = box.getByRole('spinbutton')
    await number.tap()
    await keyboard(page,460)
    await number.fill('6')
    await keyboard(page,844)
    await visible(number)
  })
  await tap(page,'Закрыть')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Записать мысли')
  const notes = box.locator('textarea')
  await docked(box,'h2, textarea, .primary',async()=>{
    await notes.first().tap()
    await keyboard(page,369)
    await expect(box.locator('.primary')).toBeInViewport({ratio:1})
    await notes.first().fill('Заметка\n'.repeat(55))
    await notes.last().tap()
    await expect(box.locator('.primary')).toBeInViewport({ratio:1})
    await keyboard(page,395)
    await visible(notes.last())
    await notes.first().tap()
    await visible(notes.first())
    await notes.first().blur()
    await keyboard(page,844)
  })
})

test('календарь и списки времени остаются у нижнего края, пока скрывается клавиатура',async({page})=>{
  await page.goto(site+'/#demo')
  await tap(page,'Добавить')
  const picker = page.locator('.modal.picker')
  await page.getByLabel('Что я сделаю?').tap()
  await keyboard(page,420)
  await page.getByRole('button',{name:/Дата начала/}).tap()
  await expect(picker.locator('.cal-day')).toHaveCount(42)
  await docked(picker,'h2, .cal-head, .cal-day',async()=>{
    for (const height of [450,530,680,844]) await keyboard(page,height)
  })
  await picker.getByRole('button',{name:'Закрыть'}).tap()
  await page.locator('[data-reka-time-field-segment=hour]').tap()
  await keyboard(page,420)
  await tap(page,'Выбрать время')
  await expect(picker.getByRole('listbox')).toHaveCount(2)
  await docked(picker,'h2, [role=listbox], [aria-selected=true], .actions',async()=>{
    for (const height of [450,530,680,844]) await keyboard(page,height)
  })
  await tap(page,'Готово')
  await expect(page.locator('[data-reka-time-field-segment=hour]')).toHaveText('09')
})

test('список частот не перескакивает на другую сторону поля при закрытии клавиатуры',async({page})=>{
  await page.goto(site+'/#demo')
  await page.locator('.tag').first().tap()
  await page.getByRole('radio',{name:'Отдельный замер'}).tap()
  await page.getByLabel('Единица',{exact:true}).tap()
  await keyboard(page,380)
  const frequency = page.getByRole('combobox',{name:'Частота проверок'})
  await frequency.tap()
  const choices = page.getByRole('listbox',{name:'Частота проверок'})
  await expect(choices).toBeInViewport({ratio:1})
  await docked(choices,'[role=option]',async()=>{
    for (const height of [420,550,690,844]) await keyboard(page,height)
  })
  await choices.getByRole('option',{name:'Раз в месяц'}).tap()
  await expect(frequency).toContainText('Раз в месяц')
  await expect(frequency).toBeFocused()
})

test('на маленьком экране прокручиваются только перекрытые поля, в том числе время',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  await tap(page,'Добавить')
  const editor = page.locator('.item-form')
  const title = editor.getByLabel('Что я сделаю?')
  const hour = editor.locator('[data-reka-time-field-segment=hour]')
  const minute = editor.locator('[data-reka-time-field-segment=minute]')
  const amount = editor.getByLabel(/План на день/)
  const background = await page.evaluate(()=>scrollY)
  await stationary(editor,'h2',async()=>{
    await title.tap()
    await keyboard(page,275)
    await visible(title)
    await nextField(hour)
    await stationary(editor,'.segments',async()=>{
      await nextField(minute)
      await keyboard(page,305)
    })
    await nextField(amount)
    await keyboard(page,275)
    await visible(amount)
    await nextField(hour)
    await nextField(title)
    await keyboard(page,568)
    await visible(title)
  })
  expect(await page.evaluate(()=>scrollY)).toBe(background)
})

test('горизонтальный экран оставляет место для ввода в недельном разборе',async({page})=>{
  await page.setViewportSize({width:844,height:390})
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Разобрать неделю')
  const note = page.locator('.weekly textarea')
  await note.tap()
  await keyboard(page,176)
  await visible(note)
  await note.fill('Новая заметка')
  await keyboard(page,390)
  await visible(note)
  await expect(page.getByRole('button',{name:'Далее'})).toBeInViewport({ratio:1})
})

test('в мастере клавиатура и нижнее меню не перекрывают активный ввод',async({page})=>{
  await page.route('**/api/plan**',route=>route.fulfill({json:{id:'local',revision:0,plan:null}}))
  await page.goto(site+'/#start')
  await tap(page,'Английский')
  await tap(page,'Далее')
  const amounts = page.locator('.amounts')
  const current = amounts.getByLabel('Сейчас')
  await current.tap()
  await keyboard(page,440)
  await visible(current)
  await stationary(amounts,'input:not([aria-hidden=true],[type=hidden])',async()=>{
    await nextField(amounts.getByLabel('Цель',{exact:true}))
    await nextField(amounts.getByLabel('Единица',{exact:true}))
    await nextField(current)
  })
  await keyboard(page,844)
  await visible(current)
})
