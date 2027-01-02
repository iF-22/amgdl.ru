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

test('параллакс остаётся включённым при смене раздела и выключается после перезапуска',async({context})=>{
  await mockTilt(context)
  async function launch() {
    const page = await context.newPage()
    await page.emulateMedia({colorScheme:'dark'})
    await page.goto(site+'/#demo')
    const menu = page.getByRole('button',{name:'Ещё',exact:true})
    await menu.tap()
    const tilt = page.getByRole('switch',{name:'Параллакс при наклоне',exact:true})
    await expect(tilt).not.toBeChecked()
    await expect(tilt).toHaveAccessibleDescription('Только до перезапуска приложения')
    expect(await page.evaluate(()=>window.tiltRequests)).toBe(0)
    return {page,menu,tilt}
  }
  const {page,menu,tilt} = await launch()
  await tilt.tap()
  await expect(tilt).toBeChecked()
  expect(await page.evaluate(()=>localStorage.getItem('sceneTilt'))).toBeNull()
  await page.keyboard.press('Escape')
  await page.getByRole('link',{name:'Мои цели',exact:true}).tap()
  await menu.tap()
  await expect(tilt).toBeChecked()
  expect(await page.evaluate(()=>window.tiltRequests)).toBe(1)

  // An older version may have left the preference in storage.
  await page.evaluate(()=>{localStorage.sceneTilt = 'on'})
  await page.close()
  await launch()
})

test('параллакс ждёт запоздавшие данные датчиков в текущем запуске',async({page,context})=>{
  await mockTilt(context)
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(site+'/#demo')
  await page.getByRole('button',{name:'Ещё',exact:true}).tap()
  const tilt = page.getByRole('switch',{name:'Параллакс при наклоне'})
  await tilt.tap()
  const status = page.getByRole('dialog').getByRole('status')
  await expect(status).toContainText('Нет данных')
  await expect(tilt).toBeChecked()
  await expect(page.getByRole('button',{name:'Запросить доступ к датчикам'})).toBeVisible()
  await sendTilt(page,0,8)
  await expect(status).toHaveCount(0)
  await expect.poll(()=>displacement(page.locator('.hero .night-scene canvas'))).toBeCloseTo(4.7,0)
  expect(await page.evaluate(()=>window.tiltRequests)).toBe(1)
})

test('луна, ореол и дорожка плавно светлеют и гаснут один раз на спокойной воде и на волнах',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(site+'/#demo')
  await page.waitForFunction(()=>{
    const gl = document.querySelector('.plan-hero canvas')?.getContext('webgl2')
    return !!gl?.getParameter(gl.CURRENT_PROGRAM)
  })
  const samples = await page.locator('.plan-hero canvas').evaluate(el=>{
    const gl = el.getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const uniform = name=>gl.getUniformLocation(program,name)
    const w = Math.round(el.width*100/2170), h = Math.round(el.height*85/725)
    const pixels = new Uint8Array(4*w*h)
    function brightness(x,y) {
      gl.readPixels(Math.round(x*el.width/2170),Math.round(y*el.height/725),w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let sum = 0
      for (let i=0; i<pixels.length; i+=4) sum += .2126*pixels[i] + .7152*pixels[i+1] + .0722*pixels[i+2]
      return sum/(w*h)
    }
    // Draw synchronously at the same wave phase and subtract nearby open water.
    gl.uniform3f(uniform('clock'),42,0,0)
    gl.uniform2f(uniform('view'),0,0)
    return [[0,0],[1,.52]].map(([water,gust])=>{
      gl.uniform4f(uniform('shore'),water,0,0,gust)
      return [0,.125,.25,.375,.5,.625,.75,.875,1].map(moon=>{
        gl.uniform4f(uniform('air'),moon,0,0,0)
        gl.drawArrays(gl.TRIANGLES,0,3)
        return {
          disc:brightness(1140,380),
          halo:brightness(1030,380),
          reflection:brightness(1134,15)-brightness(850,15)
        }
      })
    })
  })
  for (const frames of samples) {
    // The increase should be more pronounced on the lake than on the disc.
    const discGain = frames[4].disc-frames[0].disc
    const reflectionGain = frames[4].reflection-frames[0].reflection
    expect(reflectionGain).toBeGreaterThan(1.2*discGain)
    for (const [area,[min,max]] of Object.entries({disc:[15,20],halo:[27,43],reflection:[20,33]})) {
      const light = frames.map(frame=>frame[area]-frames[0][area])
      expect(light[4]).toBeGreaterThan(min)
      expect(light[4]).toBeLessThan(max)
      for (let i=0; i<4; i++) {
        expect(light[i+1]).toBeGreaterThan(light[i])
        expect(light.at(-1-i)).toBeCloseTo(light[i],1)
      }
    }
  }
})

test('метель плавно появляется и гаснет у вершины, оставляя остальной кадр неизменным',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(site+'/#demo')
  await page.waitForFunction(()=>{
    const gl = document.querySelector('.plan-hero canvas')?.getContext('webgl2')
    return !!gl?.getParameter(gl.CURRENT_PROGRAM)
  })
  const changes = await page.locator('.plan-hero canvas').evaluate(el=>{
    const gl = el.getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const uniform = name=>gl.getUniformLocation(program,name)
    const {width,height} = el
    // Keep the other two movements and the viewing angle fixed.
    gl.uniform3f(uniform('clock'),42,0,0)
    gl.uniform2f(uniform('view'),18,-9)
    gl.uniform4f(uniform('air'),0,0,0,.645)
    gl.uniform4f(uniform('shore'),0,0,1,0)
    function render(progress) {
      gl.uniform1f(uniform('snow'),progress)
      gl.drawArrays(gl.TRIANGLES,0,3)
      const pixels = new Uint8Array(4*width*height)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return pixels
    }
    const base = render(0)
    return [.005,.6,.995,1].map(progress=>{
      const pixels = render(progress)
      let peak = 0, outside = 0
      for (let i=0; i<pixels.length; i+=4) {
        const change = Math.abs(pixels[i+1]-base[i+1])
        if (!change) continue
        const x = (i/4%width+.5)*2170/width
        const y = 725-(Math.floor(i/4/width)+.5)*725/height
        if (x>=1390 && x<=1710 && y>=180 && y<=345) peak += change
        else outside += change
      }
      return {peak,outside}
    })
  })
  const [start,wind,fade,end] = changes.map(change=>change.peak)
  expect(wind).toBeGreaterThan(100)
  expect(Math.max(start,fade)).toBeLessThan(wind*.05)
  expect(end).toBe(0)
  expect(changes.every(change=>change.outside===0)).toBe(true)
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
      if (this.canvas.closest('.night-scene') && values.length===64) {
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
  await expect.poll(starCount).toBe(13)
  const width = await checkPortrait()
  await page.setViewportSize({width:320,height:680})
  await expect.poll(starCount).toBe(13)
  expect(await checkPortrait()).toBeLessThan(width)
  await page.setViewportSize({width:844,height:390})
  await expect.poll(starCount).toBe(11)
  expect(await tipFlex()).toBeLessThan(.5)
  await page.setViewportSize({width:1280,height:820})
  await expect.poll(starCount).toBe(8)
  await page.setViewportSize({width:390,height:844})
  await expect.poll(starCount).toBe(13)
  expect(await checkPortrait()).toBe(width)
  expect(await page.evaluate(()=>window.invalidTilt)).toBeFalsy()
})
