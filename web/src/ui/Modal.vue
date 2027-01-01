<script setup>
import { nextTick, ref, watch } from 'vue'
import { DialogRoot, DialogTrigger, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import { X } from 'lucide-vue-next'

defineProps({ title:String, size:String, locked:Boolean, art:Boolean })
const open = defineModel('open', { type:Boolean, required:true })
const bounds = ref()

// Mobile keyboards can shrink and pan the visual viewport without resizing the page.
watch(open, (active, _, cleanup) => {
  const view = window.visualViewport
  if (!active || !view) return
  function resize(event) {
    bounds.value = { left:view.offsetLeft+'px', top:view.offsetTop+'px', width:view.width+'px', height:view.height+'px' }
    if (event?.type==='resize') nextTick(()=>{
      const field = document.activeElement
      if (field.matches('.modal :is(input,textarea,[contenteditable=true]):focus'))
        field.scrollIntoView({block:'nearest'})
    })
  }
  resize()
  view.addEventListener('resize',resize)
  view.addEventListener('scroll',resize)
  cleanup(()=>{
    view.removeEventListener('resize',resize)
    view.removeEventListener('scroll',resize)
  })
}, { immediate:true })

function focus(event) {
  const box = event.target
  const field = box.querySelector('[data-initial-focus]')
  const target = field && !field.disabled && matchMedia('(pointer:fine)').matches ? field : box
  event.preventDefault()
  target.focus({preventScroll:true})
}
</script>

<template>
  <DialogRoot :open="open" @update:open="value=>{ if (!locked) open=value }">
    <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger"/></DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="overlay" :style="bounds">
        <DialogContent :class="['modal',size,{illustrated:art}]" :aria-describedby="undefined"
          aria-modal="true" @open-auto-focus="focus">
          <DialogClose v-if="!locked" type="button" class="icon close" aria-label="Закрыть" title="Закрыть"><X/></DialogClose>
          <DialogTitle v-if="title">{{title}}</DialogTitle>
          <slot/>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
