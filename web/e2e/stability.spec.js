import { stationary } from './geometry.js'
import { test, expect } from '@playwright/test'
import { dateKey, blank } from '../src/plan.js'
import { appendGuide, newGuide, examples } from '../src/guide.js'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
const button = (page,name)=>page.getByRole('button',{name,exact:typeof name==='string'})
const click = (page,name)=>button(page,name).click()
const radio = (page,name)=>page.getByRole('radio',{name}).click()
const fields = 'input:not([type=hidden],[aria-hidden=true]), textarea, .control, .item-actions, .primary'

async function changeDate(page, trigger) {
  await trigger.scrollIntoViewIfNeeded()
  await stationary(trigger, '', async()=>{
    await trigger.click()
    const calendar = page.locator('.modal.picker')
    await expect(calendar.locator('.cal-day')).toHaveCount(42)
    // The opening sheet moves as a whole. Compare the grid once it has arrived.
    await calendar.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)))
    await stationary(calendar,'.cal-head, .cal-head button, table, .cal-day',async()=>{
      for(let i=0;i<5;i++) await click(page,'Следующий месяц')
      await click(page,'Предыдущий месяц')
    })
    await calendar.locator('.cal-day:not([data-outside-view])').filter({hasText:/^15$/}).click()
    await expect(calendar).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
}

test.beforeEach(async({page})=>{
  page.on('pageerror',error=>{throw error})
})

test('загрузка демо сохраняет уже выбранный раздел',async({page})=>{
  let release
  const pending=new Promise(resolve=>{release=resolve})
  await page.route('**/api/plan**',async route=>{
    await pending
    await route.fulfill({status:401})
  })
  await page.goto(site+'/#demo')
  const goals=page.getByRole('link',{name:'Мои цели'})
  await goals.click()
  await expect(goals).toHaveAttribute('aria-current','page')
  release()
  await expect(page.getByText('Демонстрационный режим')).toBeVisible()
  await expect(page).toHaveURL(site+'/#goals')
  await expect(button(page,'Изменить цель')).toBeVisible()
})

for (const [width,height] of [[320,568],[390,844],[1280,950]]) {
  test.describe('Ширина '+width,()=>{
    test.use({viewport:{width,height},hasTouch:width<500})
    test('ввод, очистка, проверка и смена способа измерения',async({page})=>{
      await page.goto(site+'/#demo')
      await page.locator('.tag').first().click()
      const editor = page.locator('.item-form')
      const baseline = editor.getByLabel('До учёта')
      const unit = editor.getByLabel('Единица',{exact:true})
      await stationary(editor,fields,async()=>{
        await baseline.fill('')
        await baseline.pressSequentially('12345678.001')
        await expect(baseline).toHaveValue('12345678,001')
        await baseline.press('Backspace')
        await expect(baseline).toHaveValue('12345678,00')
        await baseline.press('2')
        await expect(baseline).toHaveValue('12345678,002')
        await unit.fill('Ш'.repeat(16))
        await unit.fill('')
        await unit.pressSequentially('страниц')
        await baseline.fill('0')
        await expect(editor.locator('.total')).toContainText('0 страниц')
      })
      await stationary(editor,'h2,.amounts input,.item-actions',async()=>{
        await radio(page,'Отдельный замер')
        await radio(page,'Сумма действий')
      })
      await changeDate(page,button(page,/Срок цели/))
      await radio(page,'Отдельный замер')
      const frequency = page.getByRole('radiogroup',{name:'Частота проверок'})
      await frequency.scrollIntoViewIfNeeded()
      await stationary(editor,'.amounts input,.item-actions,[role=radio]',async()=>{
        for (const name of ['По событию','Раз в месяц']) {
          const choice = frequency.getByRole('radio',{name})
          await choice.click()
          await expect(choice).toBeChecked()
          await expect(choice).toBeFocused()
        }
      })
      await expect(editor.getByText('Первая проверка',{exact:true})).toBeVisible()
      await expect(button(page,'Сохранить')).toBeInViewport({ratio:1})
    })

    test('даты, часы, минуты и повторения в редакторе действия',async({page})=>{
      await page.goto(site+'/#demo')
      await page.getByRole('link',{name:'Мои цели'}).click()
      await click(page,'Добавить действие')
      const editor = page.locator('.item-form')
      const title = editor.getByLabel('Что я сделаю?')
      await stationary(editor,fields, async()=>{
        await title.pressSequentially('Новое действие')
        await expect(title).toHaveValue('Новое действие')
      })
      const hour = page.locator('[data-reka-time-field-segment=hour]')
      const minute = page.locator('[data-reka-time-field-segment=minute]')
      await hour.scrollIntoViewIfNeeded()
      await stationary(editor,fields+',.segments [contenteditable=true]',async()=>{
        await hour.click()
        await page.keyboard.type('0905')
        await expect(hour).toHaveText('09')
        await expect(minute).toHaveText('05')
        await click(page,'Убрать время')
        await expect(width<500 ? button(page,'Выбрать время') : hour).toBeFocused()
      })
      await stationary(editor,fields,async()=>{
        await click(page,'Выбрать время')
        await page.getByRole('listbox',{name:'Часы'}).getByRole('option',{name:'23'}).click()
        await page.getByRole('listbox',{name:'Минуты'}).getByRole('option',{name:'59'}).click()
        await click(page,'Готово')
        await expect(hour).toHaveText('23')
        await expect(minute).toHaveText('59')
      })
      await changeDate(page,button(page,/Дата начала/))
      const mode = page.getByRole('switch')
      await mode.scrollIntoViewIfNeeded()
      await stationary(editor,fields,async()=>{await mode.click()})
      const days = editor.locator('.weekdays')
      await days.scrollIntoViewIfNeeded()
      await stationary(editor,'.weekdays button,.item-actions',async()=>{
        for (const day of await days.getByRole('button').all()) await day.click()
      })
      await click(page,'Сохранить')
      await expect(editor).toHaveCount(0)
      const task = await page.evaluate(()=>JSON.parse(localStorage.demoPlan).tasks.at(-1))
      expect(task).toMatchObject({title:'Новое действие',time:'23:59',days:[],effort:null})
    })

    test('счётчик за день и переход между днями с разным числом дел',async({page})=>{
      await page.goto(site+'/#demo')
      await click(page,'За день · 0 из 10 страниц')
      const amount = page.getByRole('spinbutton')
      await stationary(page.locator('body'),'.modal, .modal input, .modal .primary',async()=>{
        await amount.fill('10')
        await amount.fill('')
        await amount.fill('4,5')
        await expect(amount).toHaveValue('4,5')
      })
      await click(page,'Сохранить')
      await expect(button(page,'За день · 4,5 из 10 страниц')).toBeVisible()
      await page.evaluate(()=>window.scrollTo(0,0))
      await stationary(page.locator('body'),'h1,.day-status,.calendar,.week-nav button,.week button,.report-heading',async()=>{
        await click(page,'Следующая неделя')
        await click(page,'Предыдущая неделя')
      })
    })
  })
}

async function localPlan(page,plan=blank()) {
  await page.route('**/api/plan**',route=>route.fulfill({json:{id:'local',revision:0,plan:JSON.stringify(plan)}}))
}

for (const [width,colorScheme,count] of [[320,'dark',0],[390,'light',1],[820,'light',2],[1280,'dark',2]]) {
  test('одинаковые заголовки разделов и новая цель под списком при ширине '+width,async({page})=>{
    const plan=blank(), today=dateKey(new Date())
    let id=0
    for (const sample of examples.slice(0,count)) appendGuide(plan,newGuide(today,sample.icon,sample),today,()=>String(++id))
    await localPlan(page,plan)
    await page.setViewportSize({width,height:800})
    await page.emulateMedia({colorScheme})
    await page.goto(site+'/#day')
    const hero=page.locator('.hero')
    const title=()=>hero.locator('h1').evaluate(el=>{
      const {x,y,height}=el.getBoundingClientRect()
      return {x,y,height,size:getComputedStyle(el).fontSize}
    })
    await expect(hero).toHaveText('Мой день')
    await expect(button(page,'Создать цель')).toHaveCount(count ? 0 : 1)
    await page.evaluate(()=>document.fonts.ready)
    const day=await title()
    for (const name of ['Итоги','Мои цели']) {
      await page.getByRole('link',{name}).press('Enter')
      await expect(hero).toHaveText(name)
      expect(await title()).toEqual(day)
    }
    const add=page.getByRole('link',{name:'Новая цель'})
    const grid=page.locator('.goals')
    await expect(add.locator('svg')).toBeVisible()
    const box=await add.boundingBox()
    const first=await grid.locator('.panel').first().boundingBox()
    expect(box.x).toBe(first.x)
    expect(box.width).toBe(first.width)
    if (width<=390) expect(box.width).toBe((await grid.boundingBox()).width)
    const bottom=await grid.locator('.panel').evaluateAll(cards=>Math.max(...cards.map(el=>el.getBoundingClientRect().bottom)))
    expect(box.y).toBeGreaterThan(bottom)
    await add.press('Enter')
    await expect(page.locator('.guide')).toBeVisible()
  })
}

test('неполное время и выход за границы числа не сохраняются',async({page})=>{
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Мои цели'}).click()
  await click(page,'Добавить действие')
  const editor = page.locator('.item-form')
  await editor.getByLabel('Что я сделаю?').fill('Новая привычка')
  const amount = editor.getByLabel(/План на день/)
  const hour = editor.locator('[data-reka-time-field-segment=hour]')
  await stationary(editor,fields,async()=>{
    for (const text of ['0','1000001','-1']) {
      await amount.fill(text)
      await click(page,'Сохранить')
      await expect(amount).toBeFocused()
    }
    await amount.fill('0.001')
    await hour.click()
    await page.keyboard.type('12')
    await click(page,'Сохранить')
    await expect(editor.getByRole('alert')).toContainText('Укажите часы и минуты')
    await click(page,'Убрать время')
  })
  await click(page,'Сохранить')
  await expect(editor).toHaveCount(0)
  expect(await page.evaluate(()=>JSON.parse(localStorage.demoPlan).tasks.at(-1)))
    .toMatchObject({time:'', effort:{amount:0.001}})
})

for (const [width,initialAmount] of [[360,null],[820,10]]) {
  test('замеры, подсказки, смена расписания и ошибки при ширине '+width,async({page})=>{
    const today=dateKey(new Date())
    const plan=blank()
    const sample=newGuide(today,1,{...examples[0],frequency:'event'})
    if (initialAmount) sample.intentions[0].effort={amount:initialAmount,unit:'минут'}
    let id=0
    appendGuide(plan,sample,today,()=>String(++id))
    await localPlan(page,plan)
    await page.setViewportSize({width,height:1024})
    await page.goto(site+'/#results')
    await click(page,'Разобрать неделю')
    const form=page.locator('.weekly')
    const actual=form.getByLabel('Результат, минут')
    await stationary(form,fields+',.feedback,.actions',async()=>{
      await form.getByLabel('Ориентир, минут').fill('5')
      for (const text of ['3','2','4','6','0','']) await actual.fill(text)
      await form.getByRole('textbox').fill('Заметка\n'.repeat(45))
    })
    await click(page,'Далее')
    await expect(form.locator('.evidence')).toContainText('Расписание останется без изменений')
    await expect(form.locator('.task-fields')).toHaveCount(0)
    const amount=form.getByLabel('План на день')
    await radio(page,'Добавить действие')
    await expect(amount).toHaveValue('')
    await radio(page,'Заменить действие')
    await expect(form.getByLabel('Новое действие')).toHaveValue('')
    await radio(page,'Изменить нагрузку или время')
    await stationary(form,'.options button,.time-control,.weekdays,.actions',async()=>{
      await expect(amount).toHaveValue(String(initialAmount ?? ''))
      await click(page,'Далее')
      await expect(form.getByRole('alert')).toBeVisible()
      await click(page,'Пн')
      await expect(form.getByRole('alert')).toHaveCount(0)
      if (!initialAmount) await page.getByRole('switch',{name:'Записывать количество'}).click()
      await amount.fill('5')
      await form.getByLabel('Единица').fill('минут')
    })
    await click(page,'Далее')
    await expect(form.locator('h2')).toHaveText('Как проверим решение?')
    await stationary(form,fields,async()=>{await form.getByRole('textbox').fill('Новая гипотеза')})
    await click(page,'Закрыть')
    await click(page,'Изменить замер')
    await stationary(page.locator('.modal'),fields,async()=>{
      await page.getByLabel('Ориентир, минут').fill('8')
      await page.getByLabel('Результат, минут').fill('0')
      await page.getByLabel('Что повлияло на результат?').fill('Текст'.repeat(90))
    })
  })
}

test('мастер сохраняет положение полей при переходе между вариантами ответа',async({page})=>{
  await localPlan(page)
  await page.setViewportSize({width:390,height:900})
  await page.goto(site+'/#start')
  const form=page.locator('.question')
  await stationary(form,fields+', .samples button',async()=>{await click(page,'Английский')})
  await click(page,'Далее')
  await expect(form.locator('.amounts')).toBeVisible()
  await stationary(form,'.amounts input,.guide-actions,.methods',async()=>{
    await radio(page,'Сумма действий')
    await radio(page,'Отдельный замер')
    await form.getByLabel('Цель',{exact:true}).fill('3')
    await click(page,'Далее')
    await expect(form.getByRole('alert')).toBeVisible()
    await form.getByLabel('Цель',{exact:true}).fill('30')
  })
  await changeDate(page,button(page,/Срок цели/))
  await click(page,'Далее')
  await expect(form.locator('.time-control')).toBeVisible()
  await stationary(form,fields+', .weekdays',async()=>{
    await form.getByLabel('Действие 1').fill('Много строк\n'.repeat(10))
    await page.getByRole('switch',{name:'Записывать количество'}).click()
    await form.getByLabel('План на день').fill('5')
    await form.getByLabel('Единица').fill('минут')
    await click(page,'Убрать время')
  })
  await click(page,'Далее')
  await expect(form.getByRole('spinbutton',{name:/Ориентир/})).toBeVisible()
  await stationary(form,fields,async()=>{await form.getByRole('spinbutton',{name:/Ориентир/}).fill('12,5')})
})

test('восстановление, ошибка и редактирование времени напоминания',async({page})=>{
  await page.goto(site+'/#login')
  await click(page,'Восстановить доступ')
  await page.route('**/api/auth/begin',route=>route.fulfill({status:400,json:'Проверьте код'}))
  const dialog=page.locator('.modal')
  await stationary(dialog,fields,async()=>{
    await dialog.getByLabel('Код восстановления').fill('TEST')
    await click(page,'Создать новый ключ')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.getByLabel('Код восстановления').fill('')
  })
  await click(page,'Закрыть')
  await click(page,'Ещё')
  await click(page,'Уведомления')
  await expect(dialog.locator('h2')).toHaveText('Уведомления')
  const hour=dialog.locator('[data-reka-time-field-segment=hour]')
  if (await hour.count()) {
    await stationary(dialog,'.time-control,.segments [contenteditable=true],.primary',async()=>{
      await hour.click()
      await page.keyboard.type('0015')
      await click(page,/Выбрать время/)
      await page.keyboard.press('Escape')
      await expect(hour).toHaveText('00')
      await expect(dialog.locator('[data-reka-time-field-segment=minute]')).toHaveText('15')
    })
  }
})

test('клавиатура, выбор месяца и прокрутка заметок внутри поля',async({page})=>{
  await page.setViewportSize({width:375,height:812})
  await page.goto(site+'/#demo')
  await expect(page.locator('.week')).toBeVisible()
  await stationary(page.locator('main'),'.week-nav button,.week button,.calendar,.hero',async()=>{
    await changeDate(page,button(page,/Выбрать дату/))
    await page.locator('.week button').last().click()
    await click(page,'Предыдущая неделя')
    await page.locator('.week button').first().click()
  })
  await page.getByRole('link',{name:'Итоги'}).click()
  await click(page,'Записать мысли')
  const notes=page.locator('.modal')
  await stationary(notes,fields,async()=>{
    await notes.getByLabel('Что получилось и что помешало?').fill('Первая строка\n'.repeat(60))
    await notes.getByLabel('Что изменить на следующей неделе?').fill('Планы\n'.repeat(70))
  })
  await page.keyboard.press('Escape')
  await click(page,/Выбрать дату/)
  await expect(page.locator('.cal-day:focus')).toHaveCount(1)
  await page.locator('.modal.picker').evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)))
  await stationary(page.locator('.modal.picker'),'.cal-head, .cal-day',async()=>{
    await page.keyboard.press('PageDown')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('PageUp')
  })
  await page.keyboard.press('Enter')
  await expect(button(page,/Выбрать дату/)).toBeFocused()
})
