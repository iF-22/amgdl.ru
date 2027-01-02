<script setup>
import { ref, computed, watch, provide } from 'vue'
import { DialogRoot, DialogTrigger, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import { X } from 'lucide-vue-next'
import { useViewportBounds } from './viewport'
import { holdPage, useFieldVisibility } from './fieldVisibility'

const props = defineProps({title:String, size:String, locked:Boolean, art:Boolean, navigation:Boolean})
// Work stays at the top, including nested pickers as the keyboard closes.
// Only the overflow menu belongs to the bottom navigation.
const formMode = ref()
const presentation = computed(()=>formMode.value ?? (props.navigation ? 'navigation' : 'dialog'))
provide('planDialog',{formMode, get locked(){return props.locked}})
const open = defineModel('open', { type:Boolean, required:true })
const content = ref()

const element = ()=>content.value?.$el
const bounds = useViewportBounds(()=>open.value,element)
useFieldVisibility(element)
watch(open, (active, _, cleanup)=>{
  if (!active) return
  const release = holdPage()
  if (release) cleanup(release)
}, {immediate:true})

function focus(event) {
  const box = event.target
  const field = box.querySelector('[data-initial-focus]:enabled')
  const footer = box.querySelector('[data-form-end]')
  const bottom = Math.min(box.getBoundingClientRect().bottom,footer?.getBoundingClientRect().top ?? Infinity)
  const option = box.querySelector('[data-initial-option]')
  const target = field && matchMedia('(pointer:fine)').matches
    && field.getBoundingClientRect().bottom <= bottom
    ? field : option || box.querySelector('[data-reka-calendar-cell-trigger][tabindex="0"]') || box
  event.preventDefault()
  target.focus({preventScroll:true})
  if (target===field && target.hasAttribute('data-select-initial')) target.select()
}
</script>

<template>
  <DialogRoot :open="open" @update:open="value=>{ if (!locked) open=value }">
    <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger"/></DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="overlay" :data-presentation="presentation" :style="bounds">
        <DialogContent ref="content" :data-presentation="presentation" :class="['modal',size,{illustrated:art,menu:navigation}]" :aria-describedby="undefined"
          aria-modal="true" @open-auto-focus="focus">
          <DialogClose v-if="!locked && presentation!=='editor'" type="button" class="icon close" aria-label="Закрыть" title="Закрыть"><X/></DialogClose>
          <DialogTitle v-if="title">{{title}}</DialogTitle>
          <slot/>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
