import { watch } from 'vue'
import { isEditable, observeViewport } from './viewport'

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
    if (target===event.target && target!==document.activeElement && isEditable(target)) {
      target.focus({preventScroll:true})
    }
  }
  element.addEventListener('touchstart',start,{passive:true})
  element.addEventListener('touchmove',cancel,{passive:true})
  element.addEventListener('touchcancel',cancel)
  element.addEventListener('touchend',end)
  return ()=>{
    element.removeEventListener('touchstart',start)
    element.removeEventListener('touchmove',cancel)
    element.removeEventListener('touchcancel',cancel)
    element.removeEventListener('touchend',end)
  }
}

function stickyHeight(element) {
  return element && getComputedStyle(element).position==='sticky' ? element.offsetHeight : 0
}

function pageBounds(view, form, editing) {
  form.style.setProperty('--page-input-height',view.height+'px')
  form.toggleAttribute('data-short-input',editing && view.height<280)
  const top = Math.max(view.top,stickyHeight(form.querySelector('.form-guidance')))
  const nav = document.querySelector('#app > nav')
  let bottom = view.top + view.height
  if (nav?.offsetHeight && getComputedStyle(nav).position==='fixed') {
    bottom = Math.min(bottom,nav.getBoundingClientRect().top)
  }
  return {top,bottom}
}

// Use the same insets for native keyboard navigation and manual corrections.
// In a short viewport the bars can enter the normal document flow instead.
function dialogBounds(dialog) {
  const {top,bottom} = dialog.getBoundingClientRect()
  const start = stickyHeight(dialog.querySelector('[data-form-start]'))
  const end = stickyHeight(dialog.querySelector('[data-form-end]'))
  dialog.style.setProperty('--form-start',start+'px')
  dialog.style.setProperty('--form-end',end+'px')
  return {top:top+start,bottom:bottom-end}
}

function reveal(field, scroll, {top,bottom}, restoreLabel) {
  if (bottom<=top) return
  const grouped = isEditable(field) || field.matches('[aria-invalid=true]')
  let rect = ((grouped && field.closest('.time-control')) || field).getBoundingClientRect()
  if (rect.height > bottom-top) rect = field.getBoundingClientRect()
  const visible = rect.top >= top-0.5 && rect.bottom <= bottom+0.5
  if (visible && !restoreLabel) return
  // After rotation the input can fit while its label is behind the header.
  const label = grouped && field.closest('.field')?.getBoundingClientRect()
  const start = label && rect.bottom-label.top <= bottom-top ? label.top : rect.top
  if (visible && start >= top-0.5) return
  const gap = Math.min(8, Math.max(0, (bottom-top-(rect.bottom-start))/2))
  if (start < top-0.5) scroll.scrollTop += start-top-gap
  else scroll.scrollTop += Math.min(start-top,rect.bottom-bottom+gap)
}

// One scrolling surface per form. Wait for native focus scrolling and the new
// layout, then correct only the uncovered distance. Do not refocus the field,
// rewrite its selection or fight the user's own scrolling.
export function useFieldVisibility(root) {
  watch(root, (element, _, cleanup)=>{
    if (!element) return
    const dialog = element.matches('.modal')
    let view, frame, lastWidth, lastSpace
    function check() {
      frame = undefined
      const field = document.activeElement
      const focused = field!==element && element.contains(field)
      const editing = focused && isEditable(field)
      const bounds = dialog ? dialogBounds(element) : pageBounds(view,element,editing)
      const space = bounds.bottom-bounds.top
      const restoreLabel = lastWidth!==element.clientWidth || space > lastSpace
      lastWidth = element.clientWidth
      lastSpace = space
      if (!focused) return
      // Only the choices scroll. Keep the picker heading and close button in place.
      const list = field.closest('.option-list')
      if (list && list!==field) return reveal(field,list,list.getBoundingClientRect())
      if (!editing && !field.matches('button:focus-visible,[aria-invalid=true],[role=combobox]')) return
      const bar = field.closest('[data-form-start],[data-form-end]')
      if (bar && getComputedStyle(bar).position==='sticky') return
      reveal(field,dialog ? element : document.scrollingElement,bounds,restoreLabel)
    }
    function schedule() {
      frame ??= requestAnimationFrame(check)
    }
    // ResizeObserver runs before paint. Waiting for the next frame here
    // would briefly show the newly sized editor with the field obscured.
    const observer = new ResizeObserver(()=>{
      cancelAnimationFrame(frame)
      check()
    })
    observer.observe(element)
    if (dialog) {
      for (const bar of element.querySelectorAll('[data-form-start],[data-form-end]')) observer.observe(bar)
      if (ios) cleanup(focusOnTap(element))
    } else {
      cleanup(observeViewport(root,rect=>{
        // A manual pan changes only the offset. Remember it for the next
        // focus change, without snapping the page back to the current field.
        if (view?.width !== rect.width || view?.height !== rect.height) schedule()
        view = rect
      }))
      element.addEventListener('focusout',schedule)
    }
    // Next/Previous on the phone keyboard can move focus without a resize.
    element.addEventListener('focusin',schedule)
    cleanup(()=>{
      cancelAnimationFrame(frame)
      observer.disconnect()
      element.removeEventListener('focusin',schedule)
      element.removeEventListener('focusout',schedule)
    })
  }, {flush:'post'})
}
