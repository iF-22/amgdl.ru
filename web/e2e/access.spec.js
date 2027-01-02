import { test, expect } from '@playwright/test'
import jsQR from 'jsqr'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
const button = (page,name)=>page.getByRole('button',{name,exact:true})
const click = (page,name)=>button(page,name).click()
const post = (page,path,data={})=>page.request.post(site+'/api/'+path,{headers:{Origin:site},data})
const plan = async page=>(await page.request.get(site+'/api/plan')).json()
async function authenticator(page) {
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,
    isUserVerified:true,automaticPresenceSimulation:true
  }})
}
async function account(page) {
  await click(page,'Ещё')
  await click(page,'Мой аккаунт')
  await expect(page.getByText('Активные устройства')).toBeVisible()
}
async function register(page) {
  await authenticator(page)
  await page.goto(site+'/#day')
  await click(page,'Создать цель')
  await expect(page.locator('.guide')).toHaveCount(0)
  await click(page,'Создать ключ доступа')
  const secret=await page.locator('.secret').innerText({timeout:6000})
  expect(secret).toMatch(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/)
  await expect(page.getByRole('link',{name:'Скачать'})).toHaveAttribute('download','recovery-code.txt')
  await click(page,'Продолжить')
  await expect(page.locator('.guide')).toBeVisible()
  expect((await plan(page)).plan).toBeNull()
  return secret
}
async function createGoal(page) {
  await click(page,'Чтение')
  for (const step of ['Результат','Действия','Мой план']) {
    await click(page,'Далее')
    await expect(page.locator('.step-top')).toContainText(step)
  }
  await click(page,'Сохранить план')
  await expect(page.getByText('План сохранён')).toBeVisible()
}
async function readQr(page) {
  const data = await page.locator('svg.qr').evaluate(async node=>{
    const img=new Image()
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(node))
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=440
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,440,440)
    return Array.from(ctx.getImageData(0,0,440,440).data)
  })
  const {data:link} = jsQR(Uint8ClampedArray.from(data),440,440)
  expect(link.startsWith(site+'/#pair=')).toBeTruthy()
  return link
}

test('demo stays local and hidden until explicitly opened',async({page})=>{
  const writes=[]
  page.on('request',req=>{ if (req.method()==='PUT') writes.push(req.url()) })
  await page.goto(site+'/#day')
  await expect(page.getByText('С чего начнём?')).toBeVisible()
  expect(await page.evaluate(()=>localStorage.demoPlan)).toBeUndefined()
  await click(page,'Попробовать на примере')
  await click(page,'За день · 0 из 10 страниц')
  await page.getByRole('spinbutton').fill('7')
  await click(page,'Сохранить')
  await expect(button(page,'За день · 7 из 10 страниц')).toBeVisible()
  await click(page,'Выйти из демо')
  await page.reload()
  await expect(page.getByText('С чего начнём?')).toBeVisible()
  await click(page,'Попробовать на примере')
  await expect(button(page,'За день · 7 из 10 страниц')).toBeVisible()
  await click(page,'Создать свою цель')
  await expect(button(page,'Создать ключ доступа')).toBeVisible()
  expect(writes).toEqual([])
})

test('notifications read the device time zone whenever the dialog opens',async({page})=>{
  await page.route('**/api/plan',route=>route.fulfill({json:{id:'test',revision:0,plan:null}}))
  await page.goto(site+'/#day')
  const zone = await page.evaluate(()=>Intl.DateTimeFormat().resolvedOptions().timeZone)
  await click(page,'Ещё')
  await click(page,'Уведомления')
  await expect(page.getByText('Часовой пояс — '+zone,{exact:true})).toBeVisible()
  await click(page,'Закрыть')
  await page.evaluate(()=>{ Intl.DateTimeFormat.prototype.resolvedOptions = ()=>({}) })
  await click(page,'Ещё')
  await click(page,'Уведомления')
  await expect(page.getByText(/Не удалось определить часовой пояс/)).toBeVisible()
  await expect(button(page,'Включить уведомления')).toBeDisabled()
})

test('discoverable passkey, real plan, isolated demo and recovery',async({page,browser})=>{
  const registration=page.waitForResponse(site+'/api/auth/begin')
  const code=await register(page)
  const {rp,user}=await (await registration).json()
  expect(rp).toMatchObject({id:new URL(site).hostname,name:'Личные цели'})
  expect(user.name).toMatch(/^Аккаунт · [0-9A-F]{6}$/)
  expect(user.displayName).toBe(user.name)
  await createGoal(page)
  const personal = await plan(page)
  expect(JSON.parse(personal.plan).goals).toHaveLength(1)
  await click(page,'Ещё')
  await click(page,'Попробовать на примере')
  await click(page,'За день · 0 из 10 страниц')
  await page.getByRole('spinbutton').fill('6')
  await click(page,'Сохранить')
  await click(page,'Выйти из демо')
  await expect(button(page,'За день · 0 из 10 страниц')).toBeVisible()
  expect((await plan(page)).revision).toBe(personal.revision)
  await account(page)
  await click(page,'Выйти на этом устройстве')
  await click(page,'Войти')
  await click(page,'Войти с ключом доступа')
  await expect(button(page,'За день · 0 из 10 страниц')).toBeVisible()
  const restored=await browser.newPage()
  await authenticator(restored)
  await restored.goto(site+'/#login')
  await click(restored,'Восстановить доступ')
  await restored.locator('input').fill(code)
  await click(restored,'Создать новый ключ')
  await expect(restored.locator('.secret')).toBeVisible()
  expect(await restored.locator('.secret').innerText()).not.toBe(code)
  await click(restored,'Продолжить')
  await expect(button(restored,'За день · 0 из 10 страниц')).toBeVisible()
  expect((await plan(restored)).id).toBe(personal.id)
  expect((await page.request.get(site+'/api/plan')).status()).toBe(401)
  expect((await post(page,'auth/begin',{action:'recover',code})).status()).toBe(400)
  await account(restored)
  await click(restored,'Удалить аккаунт')
  await click(restored,'Удалить навсегда')
  await expect(restored.getByText('С чего начнём?')).toBeVisible()
  expect((await restored.request.get(site+'/api/plan')).status()).toBe(401)
  await restored.close()
})

test('QR authorizes only the requesting browser and permits an explicitly approved second passkey',async({page,browser})=>{
  await register(page)
  await createGoal(page)
  const desktop=await browser.newPage()
  await authenticator(desktop)
  await desktop.goto(site+'/#login')
  await click(desktop,'Войти по QR-коду')
  const link=await readQr(desktop)
  const ticketId=link.split('=')[1]
  expect((await post(page,'poll',{ticketId})).status()).toBe(410)
  // Simulate opening a camera link in the phone browser.
  await page.goto(site+'/help/')
  await page.goto(link)
  const approve = button(page,'Разрешить вход')
  await expect(approve).toBeDisabled()
  await expect(page.locator('.digits')).toHaveText(await desktop.locator('.digits').innerText())
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').last().check()
  await approve.click()
  await expect(page.getByText('Вход разрешён')).toBeVisible()
  await click(desktop,'Добавить ключ доступа')
  await expect(button(desktop,'За день · 0 из 10 страниц')).toBeVisible()
  await click(desktop,'За день · 0 из 10 страниц')
  await click(desktop,'Закрыть')
  await expect(desktop.getByRole('dialog')).not.toBeVisible()
  expect((await plan(desktop)).id).toBe((await plan(page)).id)
  expect((await post(desktop,'poll',{ticketId})).status()).toBe(410)
  expect((await post(page,'auth/inspect',{ticketId})).status()).toBe(410)
  await click(page,'Готово')
  await account(page)
  await expect(page.locator('.entry')).toHaveCount(4)
  await click(page,'Завершить')
  await expect(page.locator('.entry')).toHaveCount(3)
  expect((await desktop.request.get(site+'/api/plan')).status()).toBe(401)
  await desktop.reload()
  await click(desktop,'Войти')
  await click(desktop,'Войти с ключом доступа')
  await expect(button(desktop,'За день · 0 из 10 страниц')).toBeVisible()
  await page.getByTitle('Удалить ключ').last().click()
  await click(page,'Удалить ключ')
  await expect(page.getByTitle('Удалить ключ')).toHaveCount(0)
  await expect(page.locator('.entry')).toHaveCount(3)
  await desktop.close()
})

test('interrupted writes retry and never switch to demo',async({page})=>{
  await register(page)
  await createGoal(page)
  await page.context().setOffline(true)
  await click(page,'За день · 0 из 10 страниц')
  await page.getByRole('spinbutton').fill('8')
  await click(page,'Сохранить')
  await expect(page.getByText(/Изменения ждут отправки/)).toBeVisible()
  expect(await page.evaluate(()=>localStorage.demoPlan)).toBeUndefined()
  await page.context().setOffline(false)
  await expect(page.locator('.offline')).toHaveCount(0)
  await page.reload()
  await expect(button(page,'За день · 8 из 10 страниц')).toBeVisible()
})

test('QR rejection and QR login without permission to add credentials',async({page,browser})=>{
  await register(page)
  const desktop=await browser.newPage()
  await desktop.goto(site+'/#login')
  await click(desktop,'Войти по QR-коду')
  const first=await readQr(desktop)
  await page.goto(first)
  await click(page,'Отклонить')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(desktop.getByText('QR-код недействителен')).toBeVisible()
  expect((await desktop.request.get(site+'/api/plan')).status()).toBe(401)
  await click(desktop,'Показать новый QR-код')
  const second=await readQr(desktop)
  expect(first).not.toBe(second)
  await page.goto(second)
  await page.getByRole('checkbox').first().check()
  await click(page,'Разрешить вход')
  await expect(desktop.getByText('Осталось',{exact:false}).first()).toBeVisible()
  expect((await post(desktop,'auth/begin',{action:'add'})).status()).toBe(403)
  await desktop.close()
})

test('code renewal invalidates the previous code and cancellation keeps the new code valid',async({page,browser})=>{
  const original=await register(page)
  await account(page)
  await click(page,'Создать новый код восстановления')
  await click(page,'Создать новый код')
  const code=await page.locator('.secret').innerText()
  await click(page,'Продолжить')
  expect(code).not.toBe(original)
  const other=await browser.newPage()
  expect((await post(other,'auth/begin',{action:'recover',code:original})).status()).toBe(400)
  expect((await post(other,'auth/begin',{action:'recover',code})).status()).toBe(200)
  expect((await post(other,'auth/begin',{action:'recover',code})).status()).toBe(200)
  expect((await page.request.get(site+'/api/plan')).status()).toBe(200)
  await other.close()
})

test('conflicting plan versions cannot overwrite each other silently',async({page})=>{
  await register(page)
  await createGoal(page)
  const other=await page.context().newPage()
  await other.goto(site+'/#day')
  await click(other,'За день · 0 из 10 страниц')
  await click(page,'За день · 0 из 10 страниц')
  await page.getByRole('spinbutton').fill('2')
  await click(page,'Сохранить')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await other.getByRole('spinbutton').fill('4')
  await click(other,'Сохранить')
  await expect(other.getByText('План изменён на другом устройстве')).toBeVisible()
  await click(other,'С другого устройства')
  await expect(button(other,'За день · 2 из 10 страниц')).toBeVisible()
})

test('a direct start link requires access and preserves the server draft across reloads',async({page})=>{
  await authenticator(page)
  await page.goto(site+'/#start')
  await click(page,'Создать ключ доступа')
  await click(page,'Продолжить')
  await page.getByLabel('Моя цель').fill('Пройти 100 км')
  await click(page,'Далее')
  await expect(page.locator('.step-top')).toContainText('Результат')
  await expect(page.locator('.guide .primary')).toBeEnabled()
  expect(JSON.parse((await plan(page)).plan).guide.goal.title).toBe('Пройти 100 км')
  await page.reload()
  await expect(page.locator('.step-top')).toContainText('Результат')
  await click(page,'Назад')
  await expect(page.getByLabel('Моя цель')).toHaveValue('Пройти 100 км')
})

test('foreign origins and requests without a challenge cannot change account state',async({page})=>{
  const foreign=await page.request.post(site+'/api/auth/begin',{
    headers:{Origin:'https://example.org'},data:{action:'register'}
  })
  expect(foreign.status()).toBe(403)
  expect((await post(page,'auth/finish',{})).status()).toBe(400)
  expect((await post(page,'auth/begin',{action:'delete'})).status()).toBe(401)
  expect((await post(page,'auth/begin',{action:'add'})).status()).toBe(401)
  expect((await page.request.get(site+'/api/plan')).status()).toBe(401)
})

test('уведомления выключены по умолчанию, расписание и исключения сохраняются',async({page})=>{
  await register(page)
  const owner=await plan(page)
  expect(owner.settings).toEqual({actions:false,minutes:15,weekly:null,measurement:null})
  expect(owner.enabled).toBe(false)
  const day = new Date(Date.now()+4*86400000).toISOString().slice(0,10)
  const task = {goal:'g',time:'13:00',days:[],start:day,done:[]}
  const fixture = {
    goals:[{id:'g',icon:2,title:'Книга',unit:'страниц',value:0,target:100,due:day,frequency:'event'}],
    tasks:[{...task,id:'a',title:'Прочитать главу'},{...task,id:'b',title:'Сделать заметки'}],
    reviews:{}
  }
  const save=await page.request.put(site+'/api/plan',{headers:{Origin:site},data:{owner:owner.id,plan:fixture,revision:0}})
  expect(save.ok()).toBe(true)
  // Keep the worker, API and database real. Substitute only the browser's external push provider.
  await page.addInitScript(()=>{
    window.promptCount=0
    Notification.requestPermission=async()=>{window.promptCount++;return 'granted'}
    const encode = bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
    PushManager.prototype.getSubscription=async()=>null
    PushManager.prototype.subscribe=async()=>{
      const key = await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey'])
      const p256dh=encode(new Uint8Array(await crypto.subtle.exportKey('raw',key.publicKey)))
      const auth=encode(crypto.getRandomValues(new Uint8Array(16)))
      return {endpoint:'https://fcm.googleapis.com/fcm/send/'+crypto.randomUUID(),toJSON:()=>({keys:{p256dh,auth}})}
    }
  })
  await page.setViewportSize({width:390,height:844})
  await page.goto(site+'/#day')
  await page.reload()
  const toggle = name=>page.getByRole('switch',{name})
  const open = async()=>{
    await click(page,'Ещё')
    await page.getByRole('button',{name:/^Уведомления/}).click()
  }
  await open()
  await expect(page.getByRole('switch',{checked:true})).toHaveCount(0)
  await expect(button(page,'Включить уведомления')).toBeDisabled()
  await toggle('Напоминать о действиях').click()
  await expect(page.locator('.upcoming')).toContainText('12:45 · 2 действия')
  await page.getByRole('combobox').click()
  await page.getByRole('option',{name:'За 30 минут'}).click()
  await expect(page.locator('.upcoming')).toContainText('12:30 · 2 действия')
  for (const name of ['Недельный разбор','Замеры результатов','Тихие часы','Скрывать названия']) await toggle(name).click()
  expect(await page.evaluate(()=>window.promptCount)).toBe(0)
  await click(page,'Включить уведомления')
  await expect(page.locator('.notification-panel')).toHaveCount(0)
  expect(await page.evaluate(()=>window.promptCount)).toBe(1)
  expect(await plan(page)).toMatchObject({
    enabled:true,settings:{actions:true,minutes:30,weekly:'19:00',measurement:'18:00'},
    device:{quietFrom:'23:00',quietTo:'07:00',showNames:false}
  })
  await page.goto('about:blank')
  await page.goto(site+'/#notice=actions&day='+day+'&time=13%3A00')
  await expect(button(page,'Прочитать главу')).toBeFocused()
  await click(page,'Прочитать главу')
  await toggle('Напоминать за 30 минут').click()
  await click(page,'Сохранить')
  await expect(page.locator('.item-form')).toHaveCount(0)
  expect(JSON.parse((await plan(page)).plan).tasks[0].remind).toBe(false)
  await open()
  await expect(page.locator('.upcoming')).toContainText('12:30 · 1 действие')
  await click(page,'Отключить на этом устройстве')
  await expect(page.locator('.notification-panel')).toHaveCount(0)
  expect((await plan(page)).enabled).toBe(false)
})
