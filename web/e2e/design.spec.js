import { test, expect } from '@playwright/test'
import { stationary } from './geometry.js'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
const button = (root,name)=>root.getByRole('button',{name,exact:typeof name==='string'})

for (const width of [320,1280]) {
  test('каталог, тема и клавиатура при ширине '+width,async({page})=>{
    const requests = []
    page.on('request',req=>{ if (new URL(req.url()).pathname.startsWith('/api/')) requests.push(req.url()) })
    await page.emulateMedia({colorScheme:'light'})
    await page.setViewportSize({width,height:800})
    await page.goto(site+'/design.html')
    const html = page.locator('html')
    await button(page,'Тёмная тема').click()
    await expect(html).toHaveAttribute('data-theme','dark')
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    const group = page.getByRole('radiogroup',{name:'Занятие'})
    await group.getByRole('radio',{name:'Чтение'}).press('ArrowRight')
    await expect(group.getByRole('radio',{name:'Разбор'})).toBeChecked()
    const toggle = page.getByRole('switch')
    await toggle.press('Space')
    await expect(toggle).not.toBeChecked()
    const open = button(page,'Изменить цель')
    await open.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.locator('.primary')).toHaveCount(1)
    await dialog.getByLabel('Название цели').fill('Изучить дизайн')
    await button(dialog,'Сохранить').click()
    await expect(open).toBeFocused()
    await expect(page.locator('.sample-title')).toContainText('Изучить дизайн')
    await button(page,'Удалить цель').click()
    await expect(dialog.locator('.destructive')).toHaveText('Удалить')
    await page.keyboard.press('Escape')
    await expect(button(page,'Удалить цель')).toBeFocused()
    await expect(page.locator('.sample-title')).toContainText('Изучить дизайн')
    await page.reload()
    await expect(page.locator('.sample-title')).toContainText('Прочитать книгу')
    await expect(html).toHaveAttribute('data-theme','light')
    expect(requests).toEqual([])
  })
}

test('обязательное поле и правило цели используют одно сообщение и возвращают фокус',async({page})=>{
  await page.goto(site+'/#demo')
  await page.locator('.tag').first().click()
  const form = page.locator('.item-form')
  const target = form.getByLabel('Цель',{exact:true})
  const alert = form.getByRole('alert')
  await stationary(form,'.amounts input,.item-actions',async()=>{
    for (const [value,message] of [['','Заполните поле «Цель»'],['0','больше исходного значения']]) {
      await target.fill(value)
      await button(form,'Сохранить').click()
      await expect(alert).toContainText(message)
      await expect(target).toBeFocused()
      await expect(target).toHaveAttribute('aria-invalid','true')
      await expect(target).toHaveAttribute('aria-errormessage',await alert.getAttribute('id'))
      await target.fill('300')
      await expect(alert).toHaveCount(0)
      await expect(target).not.toHaveAttribute('aria-invalid','true')
    }
  })
})

test('нажатие на кольцо меняет количество, галочка отменяет простую отметку',async({page})=>{
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Мои цели'}).click()
  await button(page,'Добавить действие').click()
  await page.getByLabel('Что я сделаю?').fill('Записать мысли')
  await page.getByRole('switch').click()
  await button(page,'Один раз').click()
  await expect(page.getByText('Один раз в дату начала')).toBeVisible()
  await expect(page.locator('.weekdays [aria-pressed=true]')).toHaveCount(0)
  await button(page,'Сохранить').click()
  await page.getByRole('link',{name:'Мой день'}).click()
  await page.getByRole('checkbox').check()
  const meter = button(page,/^За день ·/)
  await meter.click()
  await page.getByRole('spinbutton').fill('10')
  await button(page,'Сохранить').click()
  const done = page.locator('.finished')
  await expect(done.getByRole('checkbox')).toBeChecked()
  await button(done,/^За день ·/).click()
  await expect(page.getByRole('spinbutton')).toHaveValue('10')
  await page.getByRole('spinbutton').fill('4')
  await button(page,'Сохранить').click()
  await expect(button(page,'За день · 4 из 10 страниц')).toBeVisible()
  await done.getByRole('checkbox').click()
  await expect(done.locator('.task')).toHaveCount(0)
})

test('у повторяющегося действия подсказка видна до отправки',async({page})=>{
  await page.route('**/api/plan**',route=>route.fulfill({json:{id:'local',revision:0,plan:null}}))
  await page.goto(site+'/#start')
  await button(page,'Чтение').click()
  await button(page,'Далее').click()
  await button(page,'Далее').click()
  const picker = page.locator('.weekdays')
  await expect(picker).toBeVisible()
  for (const day of await picker.getByRole('button').all()) await day.click()
  await expect(page.getByText('Выберите хотя бы один день',{exact:true})).toBeVisible()
  await expect(button(page,'Один раз')).toHaveCount(0)
  await button(page,'Далее').click()
  await expect(page.getByRole('alert')).toContainText('Выберите дни')
  await button(page,'Каждый день').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(picker.locator('[aria-pressed=true]')).toHaveCount(7)
})

test('контраст текста на основных однотонных поверхностях в обеих темах',async({page})=>{
  await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'})
  await page.goto(site+'/design.html')
  for (const theme of ['light','dark']) {
    if (theme==='dark') await button(page,'Тёмная тема').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme)
    const ratios = await page.evaluate(()=>{
      const styles = getComputedStyle(document.documentElement)
      const pixel = document.createElement('canvas').getContext('2d',{willReadFrequently:true})
      function luminance(role) {
        const color = styles.getPropertyValue('--'+role)
        if (!CSS.supports('color',color)) throw new Error('Не определён цвет '+role)
        pixel.fillStyle = color
        pixel.fillRect(0,0,1,1)
        const [r,g,b] = Array.from(pixel.getImageData(0,0,1,1).data,byte=>{
          const c = byte/255
          return c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4
        })
        return 0.2126*r + 0.7152*g + 0.0722*b
      }
      const pairs = [
        ['ink','paper'],['ink','soft'],['muted','paper'],['muted','bg'],
        ['accent','tint'],['accent','paper'],['danger','paper'],
        ['on-action','action'],['on-action','destructive']
      ]
      return pairs.map(pair=>{
        const [a,b] = pair.map(luminance)
        return [pair.join(' / '),(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)]
      })
    })
    for (const [label,ratio] of ratios) expect(ratio,theme+' · '+label).toBeGreaterThanOrEqual(4.5)
  }
})

test('ошибка на телефоне не закрывает заголовок, кнопки или поле и не исчезает при правке названия',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  await page.locator('.tag').click()
  const form = page.locator('.item-form')
  const target = form.getByLabel('Цель',{exact:true})
  await target.fill('0')
  await button(form,'Сохранить').click()
  const alert = form.getByRole('alert')
  await expect(alert).toContainText('больше исходного')
  for (const height of [568,440,330]) {
    await page.setViewportSize({width:320,height})
    await expect(target).toBeFocused()
    await expect.poll(()=>form.evaluate(el=>{
      const rect = selector=>el.closest('.modal').querySelector(selector).getBoundingClientRect()
      const msg=rect('[role=alert]')
      const target=rect('[name=target]')
      const controls = [rect('.close'),rect('h2'),rect('.primary')]
      return controls.every(control=>control.top>=0 && control.bottom<=msg.top+1) &&
        msg.bottom<=target.top && target.bottom<=innerHeight
    })).toBe(true)
  }
  await form.getByLabel('Название цели').fill('Читаю книгу')
  await expect(alert).toBeVisible()
  await expect(target).toHaveAttribute('aria-invalid','true')
  await target.fill('1')
  await expect(alert).toHaveCount(0)
})

test('редактор и мастер одинаково отклоняют равные значения и допускают уменьшение',async({page})=>{
  await page.route('**/api/plan**',r=>r.fulfill({json:{id:'local',revision:0,plan:null}}))
  await page.goto(site+'/#start')
  await button(page,'Английский').click()
  const next=()=>button(page,'Далее').click()
  await next()
  const target=page.getByRole('spinbutton',{name:'Цель',exact:true})
  const check=async name=>{
    await target.fill('3')
    await button(page,name).click()
    await expect(page.getByRole('alert')).toContainText('должны различаться')
    await expect(target).toBeFocused()
    await target.fill('2')
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  await check('Далее')
  await next()
  await next()
  await button(page,'Сохранить план').click()
  await page.locator('.tag').click()
  await check('Сохранить')
  await button(page,'Сохранить').click()
  await page.getByRole('link',{name:'Мои цели'}).click()
  await expect(page.locator('.metric')).toContainText('3 → 2 минуты')
  await expect(page.locator('.metric b')).toHaveText('0%')
})

test('за день есть одна команда ввода, Escape не вызывает ошибки, фокус следует за выполненным делом',async({page})=>{
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{ if(msg.type()==='error' && msg.text().includes('TypeError')) errors.push(msg.text()) })
  await page.goto(site+'/#demo')
  await expect(page.locator('.task').getByRole('button')).toHaveCount(3)
  await page.locator('.meter').click()
  await page.getByRole('spinbutton').fill('7')
  await page.keyboard.press('Escape')
  await expect(button(page,'За день · 0 из 10 страниц')).toBeFocused()
  await page.locator('.amount').click()
  await page.getByRole('spinbutton').fill('10')
  await button(page,'Сохранить').click()
  await expect(page.locator('.finished .amount')).toBeFocused()
  await page.locator('.finished .amount').click()
  await page.getByRole('spinbutton').fill('2.5')
  await button(page,'Сохранить').click()
  await expect(button(page,'За день · 2,5 из 10 страниц')).toBeFocused()
  expect(errors).toEqual([])
})

test('подтверждения аккаунта отменяются на один уровень и возвращают фокус',async({page})=>{
  const passkeys=['Телефон','Компьютер'].map((device,id)=>({device,id,created:1700000000}))
  await page.route('**/api/plan**',r=>r.fulfill({json:{id:'local',revision:0,plan:null}}))
  await page.route('**/api/account',r=>r.fulfill({json:{passkeys,sessions:[]}}))
  await page.goto(site+'/#day')
  await button(page,'Ещё').click()
  await button(page,'Мой аккаунт').click()
  for (const label of [/Удалить ключ — Телефон/,'Создать новый код восстановления','Удалить аккаунт']) {
    const trigger=button(page,label)
    await trigger.click()
    const actions=page.locator('.confirm .actions button')
    await expect(actions.first()).toHaveText('Отмена')
    await expect(actions.last()).toHaveClass('destructive')
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Мой аккаунт')
  }
})

test('одинаковые тихие часы отмечают оба поля и объясняют причину рядом с ними',async({page})=>{
  const account={id:'local',revision:0,settings:{actions:true},device:{quietFrom:'23:00',quietTo:'23:00'}}
  await page.route('**/api/plan**',r=>r.fulfill({json:account}))
  await page.route('**/api/reminder/preview',r=>r.fulfill({json:{}}))
  await page.goto(site+'/#day')
  await button(page,'Ещё').click()
  await button(page,'Уведомления').click()
  const panel=page.locator('.notification-panel')
  const alert=panel.getByRole('alert')
  await expect(alert).toContainText('разное время')
  await expect(panel.locator('.quiet-times [aria-invalid=true]')).toHaveCount(2)
  for(const time of await panel.locator('.quiet-times .segments').all())
    await expect(time).toHaveAttribute('aria-errormessage',await alert.getAttribute('id'))
  await expect(panel.locator('.primary')).toBeDisabled()
  await panel.locator('.quiet-times [data-reka-time-field-segment=hour]').last().press('ArrowUp')
  await expect(alert).toHaveCount(0)
  await expect(panel.locator('.primary')).toBeEnabled()
})

test('в каталоге можно записать количество за день и отредактировать действие',async({page})=>{
  await page.goto(site+'/design.html')
  await button(page,'За день · 2,5 из 10 страниц').click()
  const dialog=page.getByRole('dialog')
  const field=dialog.getByRole('spinbutton')
  await expect(field).toHaveValue('2,5')
  await field.fill('4.5')
  await button(dialog,'Сохранить').click()
  await expect(button(page,'За день · 4,5 из 10 страниц')).toBeFocused()
  await button(page,'Изменить действие').click()
  await dialog.getByLabel('Что я сделаю?').fill('Своё действие')
  await button(dialog,'Сохранить').click()
  await expect(page.getByText('Своё действие',{exact:true})).toBeVisible()
  await expect(button(page,'Изменить действие')).toBeFocused()
})

test('на экране итогов один календарь, листание недели оставляет фокус на стрелке',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  await page.getByRole('link',{name:'Итоги'}).click()
  const period=page.locator('.date-label')
  await expect(page.locator('.calendar')).toHaveCount(1)
  await expect(page.locator('.hero')).toHaveText('Итоги')
  await expect(page.locator('.hero button,.week-jump')).toHaveCount(0)
  const current=await period.innerText()
  const back=button(page,'Предыдущая неделя')
  await back.press('Enter')
  await expect(period).not.toHaveText(current,{useInnerText:true})
  await expect(back).toBeFocused()
  await expect(period).toBeInViewport()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const forward=button(page,'Следующая неделя')
  await forward.press('Space')
  await expect(period).toHaveText(current,{useInnerText:true})
  await expect(forward).toBeFocused()
})

test('сбой записи виден в активном окне и не изменяет план',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(site+'/#demo')
  await page.locator('.task-name').first().click()
  const before=await page.evaluate(()=>{
    const setItem=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value) {
      if (key==='demoPlan') throw new DOMException('Quota exceeded','QuotaExceededError')
      return setItem.call(this,key,value)
    }
    return localStorage.getItem('demoPlan')
  })
  const form=page.locator('.item-form')
  await form.getByLabel('Что я сделаю?').fill('Изменённое действие')
  await button(form,'Сохранить').click()
  await expect(form.getByRole('alert')).toContainText('Не удалось записать')
  const remove=button(form,'Удалить')
  await remove.click()
  const confirm=page.locator('.modal.confirm')
  await button(confirm,'Удалить').click()
  await expect(confirm.getByRole('alert')).toContainText('Не удалось записать')
  await expect(confirm.getByRole('alert')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(remove).toBeFocused()
  await remove.click()
  await expect(confirm.getByRole('alert')).toHaveCount(0)
  await button(confirm,'Отмена').click()
  await button(form,'Отмена').click()
  await expect(page.getByText('Изменённое действие')).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('demoPlan'))).toEqual(before)
})

test('стрелки клавиатуры только перемещают фокус в неделе, Enter выбирает день',async({page})=>{
  await page.clock.setFixedTime(new Date(2027,0,2,12))
  await page.goto(site+'/#demo')
  await button(page,'Следующая неделя').press('Enter')
  const week=page.locator('.week button')
  const title=page.locator('.report-heading h2')
  await page.keyboard.press('Tab')
  await expect(week.first()).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(week.nth(1)).toBeFocused()
  await expect(title).toHaveText('План на сегодня')
  await page.keyboard.press('Enter')
  await expect(title).toHaveText('План на 5 января')
  await expect(week.nth(1)).toHaveAttribute('aria-pressed','true')
  await button(page,'Следующая неделя').click()
  await expect(title).toHaveText('План на 5 января')
  const period=button(page,/Выбрать дату/)
  await period.click()
  await page.locator('.cal-day[data-selected]').click()
  await expect(period).toBeFocused()
  await expect(week.nth(1)).toHaveAttribute('aria-pressed','true')
  await expect(title).toHaveText('План на 5 января')
})
