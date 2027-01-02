import { nextTick, watch } from 'vue'

// On iOS this property exists in Safari (false) and in home-screen apps (true).
const ios = 'standalone' in navigator

// On touch devices the browser can still scroll a page with overflow:hidden
// to reveal a focused field. Keep the page in place across nested dialogs.
let dialogs = 0
let pagePosition
export function holdPage() {
  const app = document.getElementById('app')
  if (!app || !matchMedia('(any-pointer:coarse)').matches) return
  if (dialogs++ === 0) {
    pagePosition = {y:scrollY, hash:location.hash}
    // Keep Safari's scroll range so the tab bar can collapse in landscape.
    // A home-screen app has no toolbar and can lock the document entirely.
    if (!navigator.standalone) document.body.style.setProperty('--page-height',app.offsetHeight+'px')
    document.body.style.setProperty('--page-top',-pagePosition.y+'px')
    document.body.classList.add('dialog-open')
  }
  return ()=>{
    if (--dialogs === 0) {
      document.body.classList.remove('dialog-open')
      document.body.style.removeProperty('--page-top')
      document.body.style.removeProperty('--page-height')
      if (location.hash === pagePosition.hash) window.scrollTo(0,pagePosition.y)
    }
  }
}

// On iOS, letting the default tap focus the field can pan the entire app
// before the keyboard resize. Leave swipes and native text selection alone.
function focusOnTap(element) {
  let field
  function start(event) {
    field = event.touches.length===1 ? event.target : null
  }
  function cancel() { field = null }
  function end(event) {
    const target = field
    cancel()
    if (target===event.target && target!==document.activeElement && target.matches(fieldSelector)) {
      target.focus({preventScroll:true})
    }
  }
  element.addEventListener('touchstart',start,{passive:true})
  element.addEventListener('touchmove',cancel,{passive:true})
  element.addEventListener('touchend',end)
  return ()=>{
    element.removeEventListener('touchstart',start)
    element.removeEventListener('touchmove',cancel)
    element.removeEventListener('touchend',end)
  }
}

const fieldSelector = 'input:not([aria-hidden=true]),textarea,[contenteditable=true]'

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
      if (!element.contains(field) || !field.matches(fieldSelector)) return
      const panel = field.closest('.item-fields')
      if (panel) reveal(field,panel)
      // In landscape even the header and actions may need to scroll.
      const modal = field.closest('.modal')
      reveal(field,modal)
      const notice = field.form?.querySelector('.form-guidance .form-notice')
      if (notice && !modal) {
        const label = field.closest('.field') ?? field
        const overlap = notice.getBoundingClientRect().bottom + 8 - label.getBoundingClientRect().top
        if (overlap>0) document.scrollingElement.scrollTop -= overlap
      }
    })
    const panel = element.querySelector('.item-fields')
    const observer = new ResizeObserver(check)
    if (panel) observer.observe(panel)
    if (element.matches('.modal')) {
      observer.observe(element)
      if (ios) cleanup(focusOnTap(element))
    }
    element.addEventListener('focusin',check)
    view.addEventListener('resize',check)
    cleanup(()=>{
      observer.disconnect()
      element.removeEventListener('focusin',check)
      view.removeEventListener('resize',check)
    })
  }, {flush:'post'})
}
