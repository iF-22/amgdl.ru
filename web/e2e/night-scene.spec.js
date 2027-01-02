import { test, expect } from '@playwright/test'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844},colorScheme:'light',reducedMotion:'no-preference'})

async function mockTilt(context, denyFirst = false) {
  await context.addInitScript(deny=>{
    // Test horizontal travel. WebKit can report a 90° angle for portrait emulation.
    Object.defineProperty(screen,'orientation',{value:{angle:0}})
    window.tiltRequests = 0
    DeviceOrientationEvent.requestPermission = async()=>{
      window.tiltRequests++
      return deny && window.tiltRequests===1 ? 'denied' : 'granted'
    }
  },denyFirst)
}

function sendTilt(page, ...angles) {
  return page.evaluate(values=>{
    for (const gamma of values) {
      window.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:30,gamma}))
    }
  },angles)
}

function displacement(canvas) {
  return canvas.evaluate(el=>{
    const gl = el.getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const offset = gl.getUniform(program,gl.getUniformLocation(program,'view'))
    return Math.hypot(...offset)*el.getBoundingClientRect().width/2170
  })
}

test('ночная шапка учитывает настройки движения и запрашивает доступ при включении параллакса',async({page,context})=>{
  await mockTilt(context,true)
  await page.goto(site+'/#demo')
  const scene = page.locator('.hero .night-scene')
  const canvas = scene.locator('canvas')
  const menu = page.getByRole('button',{name:'Ещё',exact:true})
  const theme = page.getByRole('switch',{name:'Тёмная тема'})
  const tilt = page.getByRole('switch',{name:'Параллакс при наклоне'})
  await expect(page.locator('.hero')).toBeVisible()
  await expect(scene).toHaveCount(0)
  await menu.tap()
  await expect(tilt).toHaveCount(0)
  await theme.tap()
  await expect(canvas).toBeVisible()
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(scene).toBeVisible()
  await expect(canvas).toHaveCount(0)
  await expect(tilt).toHaveCount(0)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await expect(canvas).toBeVisible()
  await expect(tilt).not.toBeChecked()
  expect(await page.evaluate(()=>window.tiltRequests)).toBe(0)

  await tilt.tap()
  await expect(page.getByRole('dialog').getByRole('status')).toContainText(/доступ/)
  await expect(tilt).not.toBeChecked()
  await tilt.press('Space')
  await expect(tilt).toBeChecked()
  await sendTilt(page,0,8)
  await expect.poll(()=>displacement(canvas)).toBeCloseTo(4.7,0)
  await sendTilt(page,60)
  await expect.poll(()=>displacement(canvas)).toBeGreaterThan(6.6)
  expect(await displacement(canvas)).toBeLessThanOrEqual(7)
  await tilt.tap()
  await expect(tilt).not.toBeChecked()
  await expect.poll(()=>displacement(canvas)).toBeLessThan(.02)
  await theme.tap()
  await expect(scene).toHaveCount(0)
  await expect(tilt).toHaveCount(0)
  expect(await page.evaluate(()=>window.tiltRequests)).toBe(2)
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
})

test('параллакс сохраняется при повторном запуске и ждёт запоздавшие данные датчиков',async({context})=>{
  await mockTilt(context)
  async function launch() {
    const page = await context.newPage()
    await page.emulateMedia({colorScheme:'dark'})
    await page.goto(site+'/')
    await page.getByRole('button',{name:'Ещё',exact:true}).tap()
    const tilt = page.getByRole('switch',{name:'Параллакс при наклоне'})
    return {page,tilt}
  }
  const first = await launch()
  await first.tilt.tap()
  await expect(first.tilt).toBeChecked()
  await first.page.close()

  const {page,tilt} = await launch()
  const status = page.getByRole('dialog').getByRole('status')
  await expect(status).toContainText('Нет данных')
  await expect(tilt).toBeChecked()
  expect(await page.evaluate(()=>window.tiltRequests)).toBe(0)
  await sendTilt(page,0,8)
  await expect(status).toHaveCount(0)
  await expect.poll(()=>displacement(page.locator('.hero .night-scene canvas'))).toBeCloseTo(4.7,0)
  await page.close()

  const restored = await launch()
  await expect(restored.tilt).toBeChecked()
  const retry = restored.page.getByRole('button',{name:'Запросить доступ к датчикам'})
  await expect(retry).toBeVisible()
  await retry.press('Enter')
  await expect(retry).toHaveCount(0)
  expect(await restored.page.evaluate(()=>window.tiltRequests)).toBe(1)
  await expect(restored.tilt).toBeChecked()
  await restored.tilt.press('Space')
  await expect(restored.tilt).not.toBeChecked()
  await restored.page.close()
  const off = await launch()
  await expect(off.tilt).not.toBeChecked()
})

test('звёзды и сосна учитывают границы шапки при смене ширины и ориентации',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>{
    const gl = WebGL2RenderingContext.prototype
    const setTilt = gl.uniform2f
    gl.uniform2f = function(location,x,y) {
      if (this.canvas.closest('.night-scene') && !(Number.isFinite(x) && Number.isFinite(y))) {
        window.invalidTilt = true
      }
      return setTilt.call(this,location,x,y)
    }
    const upload = gl.uniform4fv
    gl.uniform4fv = function(location,values,...args) {
      if (this.canvas.closest('.night-scene') && values.length===36) {
        window.visibleStars = values.filter((value,i)=>i%4===3 && value>0).length
      }
      return upload.call(this,location,values,...args)
    }
  })
  await page.goto(site+'/#demo')
  const canvas = page.locator('.plan-hero canvas')
  await expect(canvas).toBeVisible()
  const starCount = ()=>page.evaluate(()=>window.visibleStars)
  const tipFlex = ()=>canvas.evaluate(el=>{
    const gl = el.getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    return gl.getUniform(program,gl.getUniformLocation(program,'tipFlex'))
  })
  const checkPortrait = async()=>{
    const {right,clearance,width} = await canvas.evaluate(el=>{
      const box = el.getBoundingClientRect()
      const hero = el.closest('.hero')
      return {
        right:(hero.getBoundingClientRect().right-box.left)*2170/box.width,
        clearance:box.top+215*box.height/725-hero.querySelector('h1').getBoundingClientRect().bottom,
        width:box.width
      }
    })
    expect(right).toBeGreaterThan(2090)
    expect(clearance).toBeGreaterThan(0)
    expect(await tipFlex()).toBe(.5)
    return width
  }
  await expect.poll(starCount).toBe(6)
  const width = await checkPortrait()
  await page.setViewportSize({width:320,height:680})
  await expect.poll(starCount).toBe(7)
  expect(await checkPortrait()).toBeLessThan(width)
  await page.setViewportSize({width:844,height:390})
  await expect.poll(starCount).toBe(5)
  expect(await tipFlex()).toBeLessThan(.5)
  await page.setViewportSize({width:1280,height:820})
  await expect.poll(starCount).toBe(3)
  await page.setViewportSize({width:390,height:844})
  await expect.poll(starCount).toBe(6)
  expect(await checkPortrait()).toBe(width)
  expect(await page.evaluate(()=>window.invalidTilt)).toBeFalsy()
})
