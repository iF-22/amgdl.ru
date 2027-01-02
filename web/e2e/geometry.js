import { expect } from '@playwright/test'

// Compare every frame, including intermediate focus changes and mounted portals.
// LayoutShift alone ignores shifts following user input.
export async function stationary(root, selector, action) {
  const stop = await root.evaluateHandle(async (el,selector)=>{
    const elements = ()=>selector ? [...el.querySelectorAll(selector)] : [el]
    await document.fonts.ready
    function screenRect(node) {
      const {x,y,width,height} = node.getBoundingClientRect()
      return {x:x-visualViewport.offsetLeft, y:y-visualViewport.offsetTop, width, height}
    }
    const boxes = elements().map(screenRect)
    let movement, frame
    function measure() {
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
  },selector)
  await action()
  const movement = await stop.evaluate(finish=>finish())
  await stop.dispose()
  expect(movement).toBeUndefined()
}
