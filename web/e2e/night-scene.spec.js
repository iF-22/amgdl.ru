import { test, expect } from '@playwright/test'

const site = process.env.TEST_ORIGIN ?? 'http://localhost:5187'
if (new URL(site).hostname!=='localhost') throw new Error('Use an isolated local instance for these tests.')
test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844},colorScheme:'light',reducedMotion:'no-preference'})

test('ночная шапка учитывает настройки движения и запрашивает доступ только при включении параллакса',async({page})=>{
  await page.addInitScript(()=>{
    window.tiltRequests = 0
    DeviceOrientationEvent.requestPermission = async()=>++window.tiltRequests===1 ? 'denied' : 'granted'
  })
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
  await page.evaluate(()=>{
    for (const gamma of [0,8]) window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:30,gamma}))
  })
  const displacement = ()=>canvas.evaluate(el=>{
    const gl = el.getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const offset = gl.getUniform(program,gl.getUniformLocation(program,'view'))
    return Math.hypot(...offset)*el.getBoundingClientRect().width/2170
  })
  await expect.poll(displacement).toBeCloseTo(4.7,0)
  await page.evaluate(()=>{
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:30,gamma:60}))
  })
  await expect.poll(displacement).toBeGreaterThan(6.6)
  expect(await displacement()).toBeLessThanOrEqual(7)
  await tilt.tap()
  await expect(tilt).not.toBeChecked()
  await expect.poll(displacement).toBeLessThan(.02)
  await theme.tap()
  await expect(scene).toHaveCount(0)
  await expect(tilt).toHaveCount(0)
  expect(await page.evaluate(()=>window.tiltRequests)).toBe(2)
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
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
