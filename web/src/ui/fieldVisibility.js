import { nextTick, watch } from 'vue'

function pageBounds() {
  const view = window.visualViewport
  const top = view?.offsetTop ?? 0
  const nav = document.querySelector('#app > nav')
  const bottom = Math.min(top + (view?.height ?? innerHeight), nav?.getBoundingClientRect().top ?? Infinity)
  return {top,bottom}
}

function reveal(field, panel) {
  const {top,bottom} = panel?.getBoundingClientRect() ?? pageBounds()
  const rect = field.getBoundingClientRect()
  const gap = Math.min(8, Math.max(0, (bottom-top-rect.height)/2))
  const scroll = panel ?? document.scrollingElement
  if (rect.top < top+gap-0.5) scroll.scrollTop += rect.top-top-gap
  else if (rect.bottom > bottom-gap+0.5) scroll.scrollTop += rect.bottom-bottom+gap
}

// Next/Previous on a phone keyboard can move focus without a viewport resize.
// Wait for native focus scrolling and for Vue to apply the new viewport bounds.
export function useFieldVisibility(root) {
  watch(root, (element, _, cleanup)=>{
    if (!element) return
    const view = window.visualViewport ?? window
    const check = ()=>nextTick(()=>{
      const field = document.activeElement
      if (!element.contains(field) || !field.matches('input:not([aria-hidden=true]),textarea,[contenteditable=true]')) return
      const panel = field.closest('.item-fields')
      if (panel) reveal(field,panel)
      // In landscape even the header and actions may need to scroll.
      reveal(field,field.closest('.modal'))
    })
    element.addEventListener('focusin',check)
    view.addEventListener('resize',check)
    cleanup(()=>{
      element.removeEventListener('focusin',check)
      view.removeEventListener('resize',check)
    })
  }, {flush:'post'})
}
