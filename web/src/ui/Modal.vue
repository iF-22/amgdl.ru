<script setup>
import { ref, watch } from 'vue'
import { DialogRoot, DialogTrigger, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import { X } from 'lucide-vue-next'
import { holdPage, useFieldVisibility } from './fieldVisibility'

defineProps({ title:String, size:String, locked:Boolean, art:Boolean })
const open = defineModel('open', { type:Boolean, required:true })
const bounds = ref()
const content = ref()

useFieldVisibility(()=>content.value?.$el)

// After rotation an iPhone home-screen app can subtract just the keyboard
// toolbar from every viewport metric. Reserve space for the missing keys.
function formHeight(view) {
  if (!navigator.standalone || view.scale !== 1) return
  const short = Math.min(screen.width,screen.height)
  if (short > 540) return
  // The keyboard itself can make a portrait viewport wider than it is tall.
  const landscape = innerWidth > short
  const height = landscape ? short : Math.max(screen.width,screen.height)
  const inset = height - view.height
  if (inset < 64 || inset > 160) return
  return Math.floor(view.height / (landscape ? 4 : 2))+'px'
}

// Mobile keyboards can shrink and pan the visual viewport without resizing the page.
watch(open, (active, _, cleanup) => {
  const view = window.visualViewport
  if (!active) return
  const release = holdPage()
  if (release) cleanup(release)
  if (!view) return
  function resize() {
    bounds.value = {
      left:view.offsetLeft+'px', top:view.offsetTop+'px', width:view.width+'px', height:view.height+'px',
      '--form-height':formHeight(view)
    }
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
  const field = box.querySelector('[data-initial-focus]:enabled')
  const target = field && matchMedia('(pointer:fine)').matches
    && field.getBoundingClientRect().bottom <= (field.closest('.item-fields') || box).getBoundingClientRect().bottom
    ? field : box.querySelector('[data-reka-calendar-cell-trigger][tabindex="0"]') || box
  event.preventDefault()
  target.focus({preventScroll:true})
}
</script>

<template>
  <DialogRoot :open="open" @update:open="value=>{ if (!locked) open=value }">
    <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger"/></DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="overlay" :style="bounds">
        <DialogContent ref="content" :class="['modal',size,{illustrated:art}]" :aria-describedby="undefined"
          aria-modal="true" @open-auto-focus="focus">
          <DialogClose v-if="!locked" type="button" class="icon close" aria-label="Закрыть" title="Закрыть"><X/></DialogClose>
          <DialogTitle v-if="title">{{title}}</DialogTitle>
          <slot/>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
