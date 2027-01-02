import { test, expect } from '@playwright/test'
import { stationary, fixedTop, fullScreen, fixedHeader } from './geometry.js'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
// A test can opt into a signed-in fixture by installing a more specific
// route. All other requests stay isolated from the local development API.
test.beforeEach(async({page})=>{
  await page.route('**/api/**',route=>route.fulfill({status:401,body:''}))
})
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
    const dialog = el.closest('.modal')
    if (dialog) {
      const box = dialog.getBoundingClientRect()
      top = Math.max(top,box.top)
      bottom = Math.min(bottom,box.bottom)
      // Sticky bars can obscure a field that is fully inside the dialog.
      for (const y of [rect.top+2,rect.bottom-2]) {
        if (!el.contains(document.elementFromPoint(rect.left+rect.width/2,y))) return Infinity
      }
    } else {
      bottom = Math.min(bottom,document.querySelector('nav').getBoundingClientRect().top)
    }
    return Math.max(0,top-rect.top,rect.bottom-bottom)
  })).toBeLessThan(1)
}

// Check the browser's insertion point. The painted caret must also be
// inspected on iOS, which draws it independently of the page.
async function selection(field,start,end=start) {
  await visible(field)
  expect(await field.evaluate(el=>[el.selectionStart,el.selectionEnd])).toEqual([start,end])
}

// The system's field navigation does not necessarily scroll the form for us.
async function nextField(field) {
  await field.evaluate(el=>el.focus({preventScroll:true}))
  await visible(field)
}

// Discover the dialogs and fields through the same public markup a new
// component contributes. No list of screen names or input labels to maintain.
test('все поля в окнах каталога сохраняют фокус и позицию ввода при повороте',async({page})=>{
  await page.goto(site+'/design.html')
  const triggers = page.locator('button[aria-haspopup=dialog]:enabled:visible')
  await triggers.first().waitFor()
  const checked = new Set()
  for (const trigger of await triggers.all()) {
    const choice = await trigger.getAttribute('role')==='combobox'
    await trigger.tap()
    const box = page.getByRole('dialog')
    await expect(box).toBeVisible()
    if (choice) await expect(box.getByRole('listbox')).toBeVisible()
    const mode = await box.getAttribute('data-presentation')
    const fields = box.locator('input:read-write:not([aria-hidden=true]):visible, textarea:read-write:visible, [contenteditable=true]:visible')
    for (const field of await fields.all()) {
      expect(mode).toMatch(/^(editor|form)$/)
      const kind = await field.evaluate(el=>el.isContentEditable ? 'time' : el.getAttribute('role') || el.localName)
      checked.add(kind)
      const edit = async()=>{
        await nextField(field)
        if (kind!=='time') await field.evaluate(el=>el.setSelectionRange(0,Math.min(1,el.value.length),'backward'))
        for (const height of [545,365]) await keyboard(page,height)
        await visible(field)
      }
      if (mode==='editor') await fixedHeader(box,edit)
      else await stationary(box,'h2,.close',edit)
      for (const [width,height] of [[844,119],[390,365]]) {
        await page.setViewportSize({width,height})
        await visible(field)
        if (kind!=='time') {
          const end = Math.min(1,(await field.inputValue()).length)
          await selection(field,0,end)
          if (end) expect(await field.evaluate(el=>el.selectionDirection)).toBe('backward')
        }
      }
      await field.blur()
      await keyboard(page,844)
    }
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    if (choice) await expect(trigger).toBeFocused()
  }
  for (const kind of ['input','spinbutton','textarea','time']) expect(checked.has(kind),kind).toBe(true)
})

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
    await fixedHeader(editor,async()=>{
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
    },'input:not([aria-hidden=true],[type=hidden]), .control')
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
  const number = box.getByRole('spinbutton')
  await stationary(box,'h2, [role=spinbutton], .primary',async()=>{
    await number.tap()
    await keyboard(page,460)
    await number.fill('6')
    await keyboard(page,844)
    await visible(number)
  })
  await number.evaluate(el=>el.setSelectionRange(0,1))
  await page.setViewportSize({width:844,height:119})
  await selection(number,0,1)
  await page.setViewportSize({width:390,height:460})
  await selection(number,0,1)
  await page.keyboard.press('7')
  await expect(number).toHaveValue('7')
  await tap(page,'Закрыть')
})

test('«За день» сохраняет курсор при повторном фокусе и принимает правку с первого нажатия',async({page})=>{
  await iphone(page,false)
  await page.goto(site+'/#demo')
  await tap(page,'За день · 0 из 10 страниц')
  const box = page.getByRole('dialog')
  const number = box.getByRole('spinbutton')
  await number.tap()
  await keyboard(page,395)
  await number.fill('10')
  await number.evaluate(el=>el.setSelectionRange(1,1))
  await number.blur()
  await keyboard(page,739)
  await expect(number).not.toBeFocused()
  await nextField(number)
  await keyboard(page,395)
  await selection(number,1)
  await page.keyboard.press('2')
  await expect(number).toHaveValue('120')
  await tap(page,'Сохранить')
  await expect(box).toHaveCount(0)
  await expect(page.getByRole('button',{name:'За день · 120 из 10 страниц'})).toBeVisible()
})

test('заметки остаются у верхнего края при открытии и закрытии клавиатуры',async({page})=>{
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Записать мысли')
  const box = page.getByRole('dialog',{name:'Заметки недели'})
  const notes = box.locator('textarea')
  await fixedHeader(box,async()=>{
    await stationary(box,'textarea',async()=>{
      await notes.first().tap()
      await visible(notes.first())
      for (const height of [720,575,460,369]) await keyboard(page,height)
      await visible(notes.first())
    })
    await expect(box.locator('.primary')).toBeInViewport({ratio:1})
    await notes.first().fill('Заметка\n'.repeat(55))
    await notes.last().tap()
    await notes.last().fill('Продолжить')
    await keyboard(page,395)
    await visible(notes.last())
    await notes.first().tap()
    await visible(notes.first())
    await notes.first().blur()
    for (const height of [490,650,760,844]) await keyboard(page,height)
    await notes.last().tap()
    await keyboard(page,401,75)
    await visible(notes.last())
    await fullScreen(box)
  })
  await tap(page,'Сохранить')
  await expect(box).toHaveCount(0)
  await expect(page.getByText('Продолжить',{exact:true})).toBeVisible()
})

test('выделение в длинной заметке сохраняется при повороте и скрытии клавиатуры без потери фокуса',async({page})=>{
  await iphone(page,false)
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(site+'/design.html#mobile-input')
  await tap(page,'Открыть заметки')
  const box = page.getByRole('dialog',{name:'Заметки недели'})
  const note = box.locator('textarea').last()
  await note.tap()
  await keyboard(page,395)
  const prefix = 'Заметка\n'.repeat(60)+'Читаю '
  await note.fill(prefix+'дома')
  await note.evaluate((el,start)=>el.setSelectionRange(start,el.value.length),prefix.length)
  for (const [width,height] of [[844,119],[844,390],[390,739],[390,395]]) {
    await page.setViewportSize({width,height})
    await fullScreen(box)
    await selection(note,prefix.length,prefix.length+4)
  }
  await page.keyboard.insertText('вечером')
  await expect(note).toHaveValue(prefix+'вечером')
  await selection(note,prefix.length+7)
  // The last line must be visible. The browser need not expose the padding after it.
  await expect.poll(()=>note.evaluate(el=>{
    const textEnd = el.scrollHeight-parseFloat(getComputedStyle(el).paddingBottom)
    return textEnd-el.scrollTop-el.clientHeight
  })).toBeLessThan(1)
})

test('после переноса строк каретка в середине и конце длинной заметки видна до следующего нажатия',async({page})=>{
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Записать мысли')
  const note = page.locator('.review-notes textarea').last()
  const line = 'Прочитать три главы, выписать пару важных мыслей и проверить записи.'
  const body = Array(12).fill(line).join('\n')
  await note.fill(body)
  for (const start of [body.length,6*(line.length+1),0]) {
    await note.evaluate((el,start)=>el.setSelectionRange(start,start),start)
    for (const [width,height] of [[844,96],[320,340]]) {
      await page.setViewportSize({width,height})
      await selection(note,start)
      await expect.poll(()=>note.evaluate((el,start)=>{
        const padding = parseFloat(getComputedStyle(el).paddingTop)
        const height = el.scrollHeight-2*padding
        // Every paragraph has identical text and therefore the same height.
        const position = start===0 ? 0 : start===el.value.length ? height : height/2
        return Math.max(0,el.scrollTop-position,position+padding-el.scrollTop-el.clientHeight)
      },start)).toBeLessThan(1)
    }
  }
})

test('на маленьком экране активная заметка видна при запоздалом обновлении видимой области',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Записать мысли')
  const box = page.getByRole('dialog',{name:'Заметки недели'})
  const notes = box.locator('textarea')
  await fixedHeader(box,async()=>{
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
    await stationary(box,'textarea',async()=>{await notes.last().press('End')})
    await notes.last().press('Shift+Tab')
    await visible(notes.first())
    await page.keyboard.press('Shift+Tab')
    await expect(box.locator('.primary')).toBeFocused()
    await expect(box.locator('.primary')).toBeInViewport({ratio:1})
  })
})

async function closeKeyboardOver(page,box,controls) {
  await fixedTop(box,controls,async()=>{
    for (const height of [450,530,680,844]) await keyboard(page,height)
  })
}

test('календарь и списки времени остаются у верхнего края, пока скрывается клавиатура',async({page})=>{
  await openNewTask(page)
  const picker = page.locator('.modal.picker')
  await page.getByLabel('Что я сделаю?').tap()
  await keyboard(page,420)
  const date = page.getByRole('button',{name:/Дата начала/})
  await date.tap()
  await expect(picker.locator('.cal-day')).toHaveCount(42)
  await closeKeyboardOver(page,picker,'.cal-head, .cal-day')
  await picker.getByRole('button',{name:'Закрыть'}).tap()
  await expect(date).toBeFocused()
  await page.locator('[data-reka-time-field-segment=hour]').tap()
  await keyboard(page,420)
  const clock = page.getByRole('button',{name:/Выбрать время/})
  await clock.tap()
  await expect(picker.getByRole('listbox')).toHaveCount(2)
  await closeKeyboardOver(page,picker,'[role=listbox], [role=option], .actions')
  await tap(page,'Готово')
  await expect(page.locator('[data-reka-time-field-segment=hour]')).toHaveText('09')
  await expect(clock).toBeFocused()
})

test('значки цели и подтверждение удаления не сдвигаются при скрытии клавиатуры',async({page})=>{
  await page.goto(site+'/#demo')
  await page.locator('.tag').first().tap()
  const title = page.getByLabel('Название цели')
  const icon = page.getByRole('button',{name:/Выбрать значок/})
  await title.tap()
  await keyboard(page,380)
  await icon.tap()
  const picker = page.getByRole('dialog',{name:'Значок цели'})
  await expect(picker.locator('.symbols button')).toHaveCount(8)
  await closeKeyboardOver(page,picker,'.symbols button')
  await page.keyboard.press('Escape')
  await expect(icon).toBeFocused()
  await title.tap()
  await keyboard(page,380)
  const remove = page.getByRole('button',{name:'Удалить',exact:true})
  await remove.tap()
  const confirm = page.getByRole('dialog',{name:/Удалить/})
  await expect(confirm.locator('.actions button')).toHaveCount(2)
  await closeKeyboardOver(page,confirm,'.actions button')
  await page.keyboard.press('Escape')
  await expect(remove).toBeFocused()
  await expect(title).toHaveValue('Прочитать книгу')
})

test('уведомления сохраняют положение при появлении и скрытии полей времени',async({page})=>{
  const account = {id:'local',revision:0,settings:{actions:true},device:{}}
  await page.route('**/api/plan**',r=>r.fulfill({json:account}))
  await page.route('**/api/reminder/preview',r=>r.fulfill({json:{}}))
  await page.goto(site+'/#day')
  await tap(page,'Ещё')
  await tap(page,'Уведомления')
  const box = page.getByRole('dialog',{name:'Уведомления'})
  const quiet = box.getByRole('switch',{name:'Тихие часы'})
  const hours = box.locator('[data-reka-time-field-segment=hour]')
  await stationary(box,'h2, .close',async()=>{
    await expect(hours).toHaveCount(0)
    await quiet.tap()
    await expect(hours).toHaveCount(2)
    await quiet.tap()
    await expect(hours).toHaveCount(0)
  })
  await quiet.tap()
  await hours.last().tap()
  await keyboard(page,375)
  await visible(hours.last())
  await page.setViewportSize({width:844,height:119})
  await visible(hours.last())
})

test('выбор цели из действия в «Моём дне» остаётся сверху и возвращает фокус',async({page})=>{
  await page.goto(site+'/#demo')
  await tap(page,'Почитать книгу после ужина')
  await page.getByLabel('Что я сделаю?').tap()
  await keyboard(page,380)
  const goal = page.getByRole('combobox',{name:'Для какой цели?'})
  await goal.tap()
  const picker = page.getByRole('dialog',{name:'Для какой цели?'})
  await expect(picker.getByRole('heading',{name:'Для какой цели?'})).toBeVisible()
  await expect(picker.getByRole('button',{name:'Закрыть'})).toBeVisible()
  const choices = picker.getByRole('listbox',{name:'Для какой цели?'})
  await expect(choices).toBeInViewport({ratio:1})
  await closeKeyboardOver(page,picker,'[role=listbox], [role=option]')
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(goal).toBeFocused()
  await goal.tap()
  await choices.getByRole('option',{name:'Прочитать книгу'}).tap()
  await expect(picker).toHaveCount(0)
  await expect(goal).toContainText('Прочитать книгу')
  await expect(goal).toBeFocused()
})

test('длинный список сохраняет активный вариант при повороте, Enter подтверждает, Escape отменяет',async({page})=>{
  await page.goto(site+'/design.html#forms')
  const field = page.getByRole('combobox',{name:'Когда напоминать'})
  await field.press('ArrowDown')
  const box = page.getByRole('dialog',{name:'Когда напоминать'})
  const last = box.getByRole('option',{name:'За 2 часа'})
  await expect(box.getByRole('option',{selected:true})).toBeFocused()
  await page.keyboard.press('End')
  for (const [width,height] of [[844,220],[844,119],[844,66],[390,370]]) {
    await page.setViewportSize({width,height})
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport({ratio:1})
    await expect(box.getByRole('button',{name:'Закрыть'})).toBeInViewport({ratio:1})
    await expect.poll(()=>box.evaluate(el=>el.getBoundingClientRect().top)).toBe(12)
  }
  await page.keyboard.press('Enter')
  await expect(field).toBeFocused()
  await expect(field).toContainText('За 2 часа')
  await field.press('Space')
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ratio:1})
  await page.keyboard.press('Home')
  await expect(box.getByRole('option').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(field).toBeFocused()
  await expect(field).toContainText('За 2 часа')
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
  await fixedHeader(editor,async()=>{
    await title.tap()
    await keyboard(page,375)
    await visible(title)
    await nextField(hour)
    await keyboard(page,275)
    await visible(hour)
    await stationary(editor,'.segments',async()=>{
      await nextField(minute)
      await keyboard(page,305)
    })
    await nextField(amount)
    for (const height of [275,245,220]) await keyboard(page,height)
    await visible(amount)
    await nextField(hour)
    await nextField(title)
    for (const height of [265,340,460,568]) await keyboard(page,height)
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
  await fixedHeader(box,async()=>{
    await tapField(amount)
    await expect(amount).toHaveValue('10')
    await amount.evaluate(el=>el.setSelectionRange(1,1))
    await keyboard(page,395)
    await visible(amount)
    expect(await page.evaluate(()=>scrollY)).toBe(y)
  })
  for (const [width,height] of [[844,119],[844,390],[390,395],[844,66],[390,395]]) {
    await page.setViewportSize({width,height})
    await fullScreen(box)
    await selection(amount,1)
    if (width===390) {
      const label = box.locator('label').filter({hasText:'План на день'})
      await expect.poll(()=>label.evaluate(el=>{
        const header = el.closest('form').querySelector('[data-form-start]')
        return el.getBoundingClientRect().top-header.getBoundingClientRect().bottom
      })).toBeGreaterThanOrEqual(-0.5)
    }
  }
  // The caret must still be between the two digits in "10".
  await page.keyboard.press('2')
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
    await fixedHeader(box,async()=>{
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

test('после ошибки поле остаётся под сообщением и доступно при повороте',async({page})=>{
  await page.goto(site+'/#demo')
  await page.locator('.tag').first().tap()
  const box = page.getByRole('dialog',{name:'Изменить цель'})
  const target = box.getByLabel('Цель',{exact:true})
  await target.tap()
  await keyboard(page,375)
  await target.fill('0')
  await tap(page,'Сохранить')
  await expect(box.getByRole('alert')).toContainText('больше исходного')
  await visible(target)
  await page.setViewportSize({width:844,height:119})
  await visible(target)
  await page.setViewportSize({width:390,height:375})
  await visible(target)
  await target.fill('301')
  await expect(box.getByRole('alert')).toHaveCount(0)
  await visible(target)
  await tap(page,'Сохранить')
  await expect(box).toHaveCount(0)
})

test('приложение с экрана «Домой» и внешняя клавиатура · фокус не уменьшает редактор',async({page})=>{
  await iphone(page)
  await openNewTask(page)
  const box = page.getByRole('dialog',{name:'Новое действие'})
  const title = box.getByLabel('Что я сделаю?')
  await fullScreen(box)
  await fixedHeader(box,async()=>{
    await box.getByRole('button',{name:'Закрыть'}).press('Tab')
    await expect(box.getByRole('button',{name:'Сохранить'})).toBeFocused()
    await page.keyboard.press('Tab')
    await visible(title)
    await page.keyboard.insertText('Чтение.')
    await page.keyboard.press('ArrowLeft')
    await selection(title,6)
    await fullScreen(box)
  },'textarea')
  await page.setViewportSize({width:844,height:390})
  await fullScreen(box)
  await selection(title,6)
  await page.keyboard.insertText(' вечером')
  await expect(title).toHaveValue('Чтение вечером.')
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
  const box = page.getByRole('dialog',{name:'Новое действие'})
  await fixedHeader(box,async()=>{
    await hour.tap()
    await keyboard(page,729)
    await aboveKeyboard(hour,427)
    await hour.blur()
    await keyboard(page,797)
  })
  await expect(save).toBeInViewport({ratio:1})
  await fullScreen(box)
})

test('недельный разбор показывает общую ошибку под шапкой и при повторном нажатии «Далее»',async({page})=>{
  await page.setViewportSize({width:390,height:414})
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Разобрать неделю')
  await tap(page,'Далее')
  await page.getByRole('radio',{name:'Изменить нагрузку или время'}).tap()
  const box = page.getByRole('dialog')
  const alert = box.getByRole('alert')
  for (const attempt of [1,2]) {
    await box.evaluate(el=>{ el.scrollTop=el.scrollHeight })
    await expect.poll(()=>box.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
    await tap(page,'Далее')
    await expect(alert).toContainText('Измените расписание или объём')
    await expect(alert,'Нажатие «Далее» №'+attempt).toBeInViewport({ratio:1})
    await expect.poll(()=>alert.evaluate(el=>{
      const header = el.closest('.modal').querySelector('[data-form-start]')
      return el.getBoundingClientRect().top>=header.getBoundingClientRect().bottom
    })).toBe(true)
  }
})

test('горизонтальный экран оставляет место для ввода в недельном разборе',async({page})=>{
  await page.setViewportSize({width:844,height:390})
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).tap()
  await tap(page,'Разобрать неделю')
  const note = page.locator('.weekly textarea')
  const box = page.getByRole('dialog')
  await fixedHeader(box,async()=>{
    await note.tap()
    for (const height of [330,295,250,220]) await keyboard(page,height)
    await visible(note)
  })
  await keyboard(page,176)
  await visible(note)
  await note.fill('Новая заметка')
  await keyboard(page,98)
  await visible(note)
  await keyboard(page,66)
  await visible(note)
  expect(await box.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  expect(await box.locator('.item-fields').evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThan(2)
  expect(await note.evaluate(el=>el.clientHeight-parseFloat(getComputedStyle(el).paddingTop)*2))
    .toBeGreaterThanOrEqual(24)
  await keyboard(page,390)
  await visible(note)
  await expect(page.getByRole('button',{name:'Далее'})).toBeInViewport({ratio:1})
  await tap(page,'Далее')
  await expect(box.getByRole('heading',{name:'Что стоит изменить?'})).toBeFocused()
  await expect.poll(()=>box.evaluate(el=>el.scrollTop)).toBe(0)
})

test('в мастере клавиатура и нижнее меню не перекрывают активный ввод',async({page})=>{
  await page.route('**/api/plan**',route=>route.fulfill({json:{id:'local',revision:0,plan:null}}))
  await page.goto(site+'/#start')
  await tap(page,'Английский')
  await tap(page,'Далее')
  const amounts = page.locator('.amounts')
  const current = amounts.getByLabel('Сейчас')
  const nav = page.locator('#app > nav')
  await expect(nav).toHaveCSS('position','absolute')
  await current.tap()
  await keyboard(page,440)
  await expect(nav).toHaveCSS('position','absolute')
  await visible(current)
  await stationary(amounts,'input:not([aria-hidden=true],[type=hidden])',async()=>{
    await nextField(amounts.getByLabel('Цель',{exact:true}))
    await nextField(amounts.getByLabel('Единица',{exact:true}))
    await nextField(current)
  })
  for (const height of [176,119,66]) {
    await page.setViewportSize({width:844,height})
    await visible(current)
  }
  await page.setViewportSize({width:390,height:440})
  await visible(current)
  await keyboard(page,844)
  await visible(current)
})
