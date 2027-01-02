import { watch } from 'vue'

// Textarea selection offsets survive rotation, but WebKit can leave the
// visible lines at the old pixel offset after wrapping the text again.
function revealCaret(field) {
  if (document.activeElement!==field || field.scrollHeight<=field.clientHeight) return
  const offset = field.selectionDirection==='backward' ? field.selectionStart : field.selectionEnd
  if (offset===0) {
    field.scrollTop = 0
    return
  }
  if (offset===field.value.length) {
    field.scrollTop = field.scrollHeight
    return
  }

  // A DOM Range cannot measure a native textarea. Lay the text out once at
  // its new width, keeping the rest of the line for correct word wrapping.
  const style = getComputedStyle(field)
  const copy = document.createElement('div')
  copy.style.cssText = 'position:fixed;inset:0 auto auto 0;box-sizing:border-box;visibility:hidden;pointer-events:none'
  copy.style.width = field.clientWidth+'px'
  for (const key of ['padding','fontFamily','fontSize','fontWeight','lineHeight','letterSpacing',
    'whiteSpace','wordBreak','overflowWrap','tabSize','direction']) copy.style[key] = style[key]
  copy.textContent = field.value
  document.body.append(copy)
  try {
    const caret = document.createRange()
    caret.setStart(copy.firstChild,offset)
    caret.collapse(true)
    const line = caret.getBoundingClientRect()
    if (!line.height) return
    const top = line.top-copy.getBoundingClientRect().top
    const bottom = top+line.height
    if (top < field.scrollTop) field.scrollTop = top-parseFloat(style.paddingTop)
    else if (bottom > field.scrollTop+field.clientHeight)
      field.scrollTop = bottom-field.clientHeight+parseFloat(style.paddingBottom)
  } finally {
    copy.remove()
  }
}

export function useTextareaCaret(input) {
  watch(input,(field,_,cleanup)=>{
    if (!field) return
    const observer = new ResizeObserver(()=>revealCaret(field))
    observer.observe(field)
    cleanup(()=>observer.disconnect())
  },{flush:'post'})
}
