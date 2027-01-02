import { expect } from '@playwright/test'

// On phones the editor occupies the usable viewport. No notch in emulation.
export async function fullScreen(dialog) {
  await expect.poll(()=>dialog.evaluate(el=>{
    const r = el.getBoundingClientRect()
    const {offsetTop,offsetLeft,width,height} = visualViewport
    return Math.max(Math.abs(r.x-offsetLeft), Math.abs(r.y-offsetTop),
      Math.abs(r.width-width), Math.abs(r.height-height), el.scrollWidth-el.clientWidth)
  })).toBeLessThan(1)
}

// Compare every frame, including intermediate focus changes and mounted portals.
// LayoutShift alone ignores shifts following user input.
export function stationary(root, selector, action) {
  return monitor(root,selector,action,false)
}

// Measure the bar and its controls on every keyboard animation frame.
// The field list may scroll, but the submit button stays under the finger.
export async function fixedHeader(root,action,extra='') {
  const bar = root.locator('[data-form-start]')
  await expect(bar.locator('.primary')).toBeInViewport({ratio:1})
  const controls = '[data-form-start], h2, .close, .primary'
  await monitor(root,extra ? controls+', '+extra : controls,action,false,0)
}

// A picker may gain height while the keyboard closes. Its upper edge
// and all controls must keep the same coordinates on the screen.
export function fixedTop(root, selector, action) {
  return monitor(root,'h2, .close, '+selector,action,true,0)
}

async function monitor(root, selector, action, checkTop, tolerance=0.5) {
  const stop = await root.evaluateHandle(async (el,{selector,checkTop,tolerance})=>{
    const elements = ()=>selector ? [...el.querySelectorAll(selector)] : [el]
    await document.fonts.ready
    function screenRect(node) {
      const {x,y,width,height} = node.getBoundingClientRect()
      return {x:x-visualViewport.offsetLeft, y:y-visualViewport.offsetTop, width, height}
    }
    const boxes = elements().map(screenRect)
    const panel = screenRect(el)
    let movement, frame
    function measure() {
      if (checkTop) {
        const {x,y,width,height} = screenRect(el)
        if (y!==12 || x!==panel.x || width!==panel.width || y+height>visualViewport.height-11) {
          movement={x,y,width,height,screenHeight:visualViewport.height}
          return
        }
      }
      const nodes = elements()
      if (!boxes.length || boxes.length!==nodes.length) {
        movement = {selector,before:boxes.length,after:nodes.length}
        return
      }
      for (const [i,node] of nodes.entries()) {
        const rect = screenRect(node)
        for (const key of ['x','y','width','height']) {
          if (Math.abs(rect[key]-boxes[i][key]) > tolerance) {
            movement = {element:node.outerHTML.slice(0,160), key, before:boxes[i][key], after:rect[key]}
            return
          }
        }
      }
      frame = requestAnimationFrame(measure)
    }
    measure()
    return async ()=>{
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      cancelAnimationFrame(frame)
      return movement
    }
  },{selector,checkTop,tolerance})
  await action()
  const movement = await stop.evaluate(finish=>finish())
  await stop.dispose()
  expect(movement).toBeUndefined()
}
