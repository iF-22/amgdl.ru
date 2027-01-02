import { expect } from '@playwright/test'

// Compare every frame, including intermediate focus changes and mounted portals.
// LayoutShift alone ignores shifts following user input.
export function stationary(root, selector, action) {
  return monitor(root,selector,action,false)
}

// A phone dialog follows the bottom of the visible screen. Its controls
// must stay fixed within it while the keyboard moves the dialog as a whole.
export function docked(root, selector, action) {
  return monitor(root,selector,action,true)
}

async function monitor(root, selector, action, docked) {
  const stop = await root.evaluateHandle(async (el,{selector,docked})=>{
    const elements = ()=>selector ? [...el.querySelectorAll(selector)] : [el]
    await document.fonts.ready
    function screenRect(node) {
      const {x,y,width,height} = node.getBoundingClientRect()
      const origin = docked ? el.getBoundingClientRect().top : visualViewport.offsetTop
      return {x:x-visualViewport.offsetLeft, y:y-origin, width, height}
    }
    const boxes = elements().map(screenRect)
    let movement, frame
    function measure() {
      if (docked) {
        const {top,bottom}=el.getBoundingClientRect()
        const gap=visualViewport.offsetTop+visualViewport.height-bottom
        if (Math.abs(gap-12)>1 || top-visualViewport.offsetTop<11) {
          movement={gap,top,screenHeight:visualViewport.height}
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
          if (Math.abs(rect[key]-boxes[i][key]) > 0.5) {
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
  },{selector,docked})
  await action()
  const movement = await stop.evaluate(finish=>finish())
  await stop.dispose()
  expect(movement).toBeUndefined()
}
