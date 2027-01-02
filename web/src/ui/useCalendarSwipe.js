import { ref } from 'vue'

// Both the week strip and the month picker page once per horizontal gesture.
// Leave scrolling and pinch zoom to the browser.
export function useCalendarSwipe(shift) {
  const drag = ref(0)
  let start
  function cancel() {
    start = null
    drag.value = 0
  }
  function begin(event) {
    cancel()
    if (event.touches.length===1) start = event.touches[0]
  }
  function move(event) {
    if (!start) return
    if (event.touches.length!==1) return cancel()
    const dx = event.touches[0].clientX-start.clientX
    const dy = event.touches[0].clientY-start.clientY
    if (Math.max(Math.abs(dx),Math.abs(dy))<10) return
    if (Math.abs(dx)<Math.abs(dy)*1.5) return cancel()
    drag.value = Math.max(-36,Math.min(36,dx/3))
  }
  function end(event) {
    if (!start) return
    const dx = event.changedTouches[0].clientX-start.clientX
    const dy = event.changedTouches[0].clientY-start.clientY
    const changed = Math.abs(dx)>=40 && Math.abs(dx)>=Math.abs(dy)*1.5
    // A gesture starting on a date or arrow must not also tap it.
    if ((drag.value || changed) && event.cancelable) event.preventDefault()
    cancel()
    if (changed) shift(dx<0 ? 1 : -1, event.currentTarget)
  }
  return {drag, swipe:{touchstart:begin, touchmove:move, touchend:end, touchcancel:cancel}}
}
