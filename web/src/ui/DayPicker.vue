<script setup>
import { computed, useId } from 'vue'
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import { weekdays } from '../plan'

const props = defineProps({disabled:Boolean, allowOnce:Boolean, from:{type:Number,default:0}})
const days = defineModel({type:Array, required:true})
const hint = useId()
const all = weekdays.map((_,i)=>i)
const offerOnce = computed(()=>props.allowOnce && days.value.length>0)
const summary = computed(()=>{
  if (!days.value.length && props.allowOnce) return 'Один раз в дату начала'
  if (!days.value.length && props.disabled) return 'Нет расписания'
  if (!days.value.some(day=>day>=props.from)) {
    if (props.from===6) return 'Выберите воскресенье'
    return props.from ? 'Выберите день с '+weekdays[props.from].toLowerCase()+' по вс' : 'Выберите хотя бы один день'
  }
  if (days.value.length===7) return 'Каждый день'
  return weekdays.filter((_,i)=>days.value.includes(i)).join(', ')
})
</script>
<template>
  <div class="field">
    <div class="field-heading">
      <span>Повторение</span>
      <button type="button" class="text-action" :disabled="disabled || (!allowOnce && days.length===7)"
        @click="days=offerOnce?[]:[...all]">{{offerOnce?'Один раз':'Каждый день'}}</button>
    </div>
    <ToggleGroupRoot type="multiple" :disabled="disabled" v-model="days" class="weekdays" aria-label="Дни повторения" :aria-describedby="hint">
      <ToggleGroupItem v-for="(day,i) in weekdays" :key="i" :value="i" class="choice">{{day}}</ToggleGroupItem>
    </ToggleGroupRoot>
    <p class="hint" :id="hint" aria-live="polite">{{summary}}</p>
  </div>
</template>
<style scoped>
.weekdays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:clamp(var(--gap-xs),1vw,var(--gap-sm))}
.weekdays .choice{min-height:42px;border-radius:var(--radius);font-size:var(--label)}
.weekdays .choice[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,currentColor 65%,transparent)}
.text-action:disabled{visibility:hidden}
</style>
