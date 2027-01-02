import { shallowRef, watch } from 'vue'

// Safari can briefly report zero or even negative dimensions during rotation.
// Prefer the smaller extent while the layout and visual viewports catch up.
export function viewRect() {
  const view = window.visualViewport
  const extent = (size, fallback)=>size > 0 ? Math.min(size,fallback) : fallback
  return {
    left: Math.max(0,view?.offsetLeft || 0),
    top: Math.max(0,view?.offsetTop || 0),
    width: extent(view?.width,innerWidth),
    height: extent(view?.height,innerHeight)
  }
}

export function isEditable(element) {
  return element?.matches('input:read-write:not([aria-hidden=true]),textarea:read-write,[contenteditable=true]')
}

// iPhone Home Screen apps can lose the keyboard inset after rotating (WebKit
// 336381). Both viewports then shrink by just the accessory bar. Reuse an
// observed keyboard height in this orientation, reserving a conservative
// writing area only if this phone has not reported one yet.
const keyboardSpace = new Map()
function writingHeight(rect) {
  if (!navigator.standalone || window.visualViewport?.scale !== 1) return rect.height
  const short = Math.min(screen.width,screen.height)
  if (short > 540) return rect.height
  // The keyboard alone can make a portrait viewport wider than it is tall.
  const landscape = innerWidth > short
  const inset = (landscape ? short : Math.max(screen.width,screen.height)) - rect.height
  if (inset > 160) keyboardSpace.set(landscape,rect.height)
  if (inset < 64 || inset > 160) return rect.height
  return keyboardSpace.get(landscape) ?? Math.floor(rect.height / (landscape ? 4 : 2))
}

// All open layers share one snapshot. A picker above an editor always gets
// the actual viewport. Only the form with the active input needs the fallback.
const subscribers = new Set()
let blurFrame
function measure() {
  const rect = viewRect()
  for (const update of subscribers) update(rect)
}

// A blur can leave the viewport dimensions untouched. Release any keyboard
// reservation after the tap has activated its target, never inside blur.
function afterBlur(event) {
  if (!isEditable(event.target)) return
  cancelAnimationFrame(blurFrame)
  blurFrame = requestAnimationFrame(measure)
}

export function observeViewport(root, apply) {
  const view = window.visualViewport
  function update(rect) {
    const active = document.activeElement
    const editing = isEditable(active) && root()?.contains(active)
    apply(editing ? {...rect,height:writingHeight(rect)} : rect)
  }
  if (!subscribers.size) {
    window.addEventListener('resize',measure)
    view?.addEventListener('resize',measure)
    view?.addEventListener('scroll',measure)
    if (navigator.standalone) document.addEventListener('focusout',afterBlur)
  }
  subscribers.add(update)
  update(viewRect())
  return ()=>{
    subscribers.delete(update)
    if (subscribers.size) return
    window.removeEventListener('resize',measure)
    view?.removeEventListener('resize',measure)
    view?.removeEventListener('scroll',measure)
    document.removeEventListener('focusout',afterBlur)
    cancelAnimationFrame(blurFrame)
  }
}

export function useViewportBounds(active, root) {
  const bounds = shallowRef()
  watch(active,(open,_,cleanup)=>{
    if (!open) return
    cleanup(observeViewport(root,({left,top,width,height})=>{
      bounds.value = {left:left+'px',top:top+'px',width:width+'px',height:height+'px'}
    }))
  },{immediate:true})
  return bounds
}
