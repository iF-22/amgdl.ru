import { test, expect } from '@playwright/test'
import { stationary, docked } from './geometry.js'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
const tap = (page,name)=>page.getByRole('button',{name,exact:true}).tap()

async function openNewTask(page) {
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Мои цели'}).tap()
  await tap(page,'Добавить действие')
}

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
    await stationary(page.locator('.modal'),'h2, input:not([aria-hidden=true],[type=hidden]), .control',async()=>{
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
  const task = page.getByRole('button',{name:'Почитать книгу после ужина',exact:true})
  await expect(task).toBeVisible()
  await page.evaluate(async()=>{ await document.fonts.ready; window.scrollTo(0,120) })
  const original = await page.evaluate(()=>scrollY)
  expect(original).toBeGreaterThan(0)
  await stationary(task,null,async()=>{
    await task.tap()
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

test('короткое окно ввода остаётся сверху при открытии клавиатуры',async({page})=>{
  await page.goto(site+'/#demo')
  await tap(page,'За день · 0 из 10 страниц')
  const box = page.locator('.modal')
  await stationary(box,'h2, [role=spinbutton], .primary',async()=>{
    const number = box.getByRole('spinbutton')
    await number.tap()
    await keyboard(page,460)
    await number.fill('6')
    await keyboard(page,844)
    await visible(number)
  })
  await tap(page,'Закрыть')
})

test('заметки остаются у верхнего края при открытии и закрытии клавиатуры',async({page})=>{
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Записать мысли')
  const box = page.getByRole('dialog',{name:'Заметки недели'})
  const notes = box.locator('textarea')
  await stationary(box,'h2, textarea, .primary',async()=>{
    await notes.first().tap()
    await visible(notes.first())
    await keyboard(page,369)
    await expect(box.locator('.primary')).toBeInViewport({ratio:1})
    await notes.first().fill('Заметка\n'.repeat(55))
    await notes.last().tap()
    await notes.last().fill('Продолжить')
    await keyboard(page,395)
    await visible(notes.last())
    await notes.first().tap()
    await visible(notes.first())
    await notes.first().blur()
    await keyboard(page,844)
    await notes.last().tap()
    await keyboard(page,401,75)
    await visible(notes.last())
  })
  await tap(page,'Сохранить')
  await expect(box).toHaveCount(0)
  await expect(page.getByText('Продолжить',{exact:true})).toBeVisible()
})

test('на маленьком экране активная заметка видна при запоздалом обновлении видимой области',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Записать мысли')
  const box = page.getByRole('dialog',{name:'Заметки недели'})
  const notes = box.locator('textarea')
  await notes.last().tap()
  // The page shrinks while the visual viewport still reports its old height.
  await keyboard(page,568,0)
  await page.setViewportSize({width:320,height:240})
  await expect(box).toBeInViewport({ratio:1})
  await visible(notes.last())
  await keyboard(page,240,0)
  await nextField(notes.first())
  await nextField(notes.last())
  await notes.last().fill('Планы')
  await stationary(box,'textarea',async()=>{
    await notes.last().press('End')
    await notes.last().press('Shift+Tab')
    await visible(notes.first())
  })
  await nextField(notes.last())
  await notes.last().press('Tab')
  await expect(box.locator('.primary')).toBeFocused()
  await expect(box.locator('.primary')).toBeInViewport({ratio:1})
})

test('календарь и списки времени остаются у нижнего края, пока скрывается клавиатура',async({page})=>{
  await openNewTask(page)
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

test('список целей не перескакивает на другую сторону поля при закрытии клавиатуры',async({page})=>{
  await openNewTask(page)
  await page.getByLabel('Что я сделаю?').tap()
  await keyboard(page,380)
  const goal = page.getByRole('combobox',{name:'Для какой цели?'})
  await goal.tap()
  const choices = page.getByRole('listbox',{name:'Для какой цели?'})
  await expect(choices).toBeInViewport({ratio:1})
  await docked(choices,'[role=option]',async()=>{
    for (const height of [420,550,690,844]) await keyboard(page,height)
  })
  await choices.getByRole('option',{name:'Прочитать книгу'}).tap()
  await expect(goal).toContainText('Прочитать книгу')
  await expect(goal).toBeFocused()
})

test('на маленьком экране прокручиваются только перекрытые поля, в том числе время',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await openNewTask(page)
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

async function iphone(page, standalone=true) {
  // iOS keeps screen in portrait coordinates even when the app is landscape.
  await page.addInitScript(standalone=>{
    Object.defineProperty(navigator,'standalone',{value:standalone})
    Object.defineProperties(screen,{width:{value:390},height:{value:844}})
  },standalone)
  await page.setViewportSize({width:390,height:standalone ? 797 : 739})
}

// A native click arrives too late to stop iOS from panning the page.
async function tapField(field) {
  const focused = await field.evaluateHandle(el=>({
    atTouchEnd:new Promise(resolve=>document.addEventListener('touchend',()=>{
      resolve(document.activeElement===el)
    },{once:true}))
  }))
  await field.tap()
  expect(await focused.evaluate(result=>result.atTouchEnd)).toBe(true)
  await focused.dispose()
}

test('Safari на iPhone · план на день в редакторе действия сохраняет позицию ввода',async({page})=>{
  await iphone(page,false)
  await page.goto(site+'/#demo')
  const task = page.getByRole('button',{name:'Почитать книгу после ужина',exact:true})
  await task.evaluate(el=>el.scrollIntoView({block:'center'}))
  const y = await page.evaluate(()=>scrollY)
  expect(y).toBeGreaterThan(0)
  await task.tap()
  const box = page.getByRole('dialog',{name:'Изменить действие'})
  const amount = box.getByLabel(/План на день/)
  await stationary(box,'h2, .close',async()=>{
    await tapField(amount)
    await expect(amount).toHaveValue('10')
    await amount.evaluate(el=>el.setSelectionRange(1,1))
    await keyboard(page,395)
    await visible(amount)
    expect(await page.evaluate(()=>scrollY)).toBe(y)
  })
  await page.setViewportSize({width:844,height:119})
  await visible(amount)
  await page.setViewportSize({width:390,height:395})
  await visible(amount)
  // The caret must still be between the two digits in "10".
  await amount.press('2')
  await expect(amount).toHaveValue('120')
  await tap(page,'Сохранить')
  await keyboard(page,739)
  await expect(box).toHaveCount(0)
  expect(await page.evaluate(()=>scrollY)).toBe(y)
})

test('цель из «Моего дня» на iPhone · касание не прокручивает страницу, смахивание не открывает ввод',async({page})=>{
  await iphone(page)
  await page.goto(site+'/#demo')
  const goal = page.locator('.tag').first()
  await goal.evaluate(el=>el.scrollIntoView({block:'center'}))
  const y = await page.evaluate(()=>scrollY)
  expect(y).toBeGreaterThan(0)
  await stationary(goal,null,async()=>{
    await goal.tap()
    const box = page.locator('.modal')
    const amount = box.getByLabel('Цель',{exact:true})
    await amount.evaluate(el=>{
      const finger = new Touch({identifier:1,target:el})
      for (const type of ['touchstart','touchmove','touchend']) {
        el.dispatchEvent(new TouchEvent(type,{bubbles:true,touches:type==='touchend'?[]:[finger]}))
      }
    })
    await expect(amount).not.toBeFocused()
    await stationary(box,'h2, .close',async()=>{
      await tapField(amount)
      await keyboard(page,427)
      await visible(amount)
      await amount.fill('301')
      await nextField(box.getByLabel('Единица',{exact:true}))
      await keyboard(page,401)
      expect(await page.evaluate(()=>scrollY)).toBe(0)
    })
    await tap(page,'Сохранить')
    await keyboard(page,797)
    await expect(box).toHaveCount(0)
  })
  expect(await page.evaluate(()=>scrollY)).toBe(y)
  await expect(goal).toBeFocused()
})

test('после поворота iPhone учитывает только панель клавиатуры · ввод и переходы между полями',async({page})=>{
  await iphone(page)
  await openNewTask(page)
  const title = page.getByLabel('Что я сделаю?')
  const hour = page.locator('[data-reka-time-field-segment=hour]')
  const amount = page.getByLabel(/План на день/)
  const save = page.getByRole('button',{name:'Сохранить',exact:true})
  async function aboveKeyboard(field, bottom) {
    await nextField(field)
    const rect = await field.boundingBox()
    expect(rect.y+rect.height).toBeLessThanOrEqual(bottom)
  }
  await title.tap()
  await title.fill('После завтрака')
  await keyboard(page,401)
  await page.setViewportSize({width:844,height:322})
  await aboveKeyboard(title,108)
  await aboveKeyboard(hour,161)
  await aboveKeyboard(amount,161)
  await page.setViewportSize({width:390,height:729})
  await aboveKeyboard(amount,427)
  await aboveKeyboard(title,401)
  await expect(title).toHaveValue('После завтрака')
  await title.blur()
  await keyboard(page,797)
  // Rotating before opening the keyboard can trigger the same iOS bug.
  await page.setViewportSize({width:844,height:390})
  await page.setViewportSize({width:390,height:797})
  await hour.tap()
  await keyboard(page,729)
  await aboveKeyboard(hour,427)
  await hour.blur()
  await keyboard(page,797)
  await expect(save).toBeInViewport({ratio:1})
  expect((await save.boundingBox()).y).toBeGreaterThan(427)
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
  await keyboard(page,98)
  await visible(note)
  await keyboard(page,66)
  await visible(note)
  expect(await note.evaluate(el=>el.clientHeight-parseFloat(getComputedStyle(el).paddingTop)*2))
    .toBeGreaterThanOrEqual(24)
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
