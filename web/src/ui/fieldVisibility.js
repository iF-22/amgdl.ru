import { nextTick, watch } from 'vue'

// On touch devices the browser can still scroll a page with overflow:hidden
// to reveal a focused field. Keep the page in place across nested dialogs.
let dialogs = 0
let pagePosition
export function holdPage() {
  const app = document.getElementById('app')
  if (!app || !matchMedia('(any-pointer:coarse)').matches) return
  if (dialogs++ === 0) {
    pagePosition = {y:scrollY, hash:location.hash}
    // Keep the original page height so Safari doesn't collapse the scroll
    // range (and change the viewport again) while the keyboard opens.
    document.body.style.setProperty('--page-height',app.offsetHeight+'px')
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
    element.addEventListener('focusin',check)
    view.addEventListener('resize',check)
    cleanup(()=>{
      observer.disconnect()
      element.removeEventListener('focusin',check)
      view.removeEventListener('resize',check)
    })
  }, {flush:'post'})
}
