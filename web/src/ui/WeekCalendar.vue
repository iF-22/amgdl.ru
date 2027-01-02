<script setup>
import { ref } from 'vue'
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
const props = defineProps({week:Array, today:String, selected:String, title:String, swipeable:Boolean})
const emit = defineEmits(['shift','pick'])
const drag = ref(0)
let start

function cancel() {
  start = null
  drag.value = 0
}
function begin(event) {
  cancel()
  if (props.swipeable && event.touches.length===1) start = event.touches[0]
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
  const shift = Math.abs(dx)>=40 && Math.abs(dx)>=Math.abs(dy)*1.5
  // A swipe starting on a day or arrow must not also tap that button.
  if ((drag.value || shift) && event.cancelable) event.preventDefault()
  cancel()
  if (!shift) return
  const direction = dx<0 ? 1 : -1
  emit('shift',direction)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    event.currentTarget.querySelector('.week').animate([
      {transform:`translateX(${direction*36}px)`,opacity:.55},
      {transform:'translateX(0)',opacity:1}
    ],{duration:170,easing:'ease-out'})
  }
}
</script>

<template>
  <section class="panel calendar" :class="{swipeable}" @touchstart.passive="begin"
    @touchmove.passive="move" @touchend="end" @touchcancel="cancel">
    <div class="panel-title">
      <h2>{{title}}</h2>
      <div class="arrows">
        <button class="icon" title="Предыдущая неделя" @click="$emit('shift',-1)"><ChevronLeft/></button>
        <button class="icon" title="Следующая неделя" @click="$emit('shift',1)"><ChevronRight/></button>
      </div>
    </div>
    <ToggleGroupRoot type="single" :model-value="selected" orientation="horizontal" class="week" aria-label="Дни недели"
      :style="drag ? {transform:'translateX('+drag+'px)'} : undefined">
      <ToggleGroupItem v-for="d in week" :key="d.key" :value="d.key" :aria-current="d.key===today?'date':undefined"
        @click="$emit('pick',d.key)" :title="d.label" :aria-label="d.name+' '+d.label">
        {{d.name}}<span :style="{'--angle':d.progress+'%'}"><b>{{d.day}}</b></span>
      </ToggleGroupItem>
    </ToggleGroupRoot>
  </section>
</template>

<style scoped>
.swipeable{touch-action:pan-y pinch-zoom;overflow:hidden;-webkit-user-select:none;user-select:none}
</style>
