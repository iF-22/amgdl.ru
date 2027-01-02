<script setup>
import { computed } from 'vue'
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-vue-next'
import { addDays, formatDay, mondayOf, parseDay, weekdays } from '../plan'
import { weekRange } from '../format'
import DatePicker from './DatePicker.vue'
import { useCalendarSwipe } from './useCalendarSwipe'

const props = defineProps({
  today:{type:String,required:true}, completion:{type:Function,required:true}, opensDay:Boolean
})
const selected = defineModel({type:String,required:true})
const monday = defineModel('monday',{type:String,required:true})
const emit = defineEmits(['pick'])
const week = computed(()=>weekdays.map((name,i)=>{
  const key = addDays(monday.value,i)
  const {total,done,partial,progress} = props.completion(key)
  const summary = total
    ? progress+'% плана · Сделано '+done+' из '+total+(partial?' · В процессе '+partial:'')
    : 'Нет запланированных действий'
  const label = (key===props.today?'Сегодня, ':'')+formatDay(key)+' · '+summary
  return {name,key,day:parseDay(key).getDate(),progress,label}
}))
// Thursday belongs to the month that contains most of the visible week.
const initialDay = computed(()=>mondayOf(selected.value)===monday.value ? selected.value : addDays(monday.value,3))
const fullDate = key=>formatDay(key,{day:'numeric',month:'long',year:'numeric'})
const period = computed(()=>fullDate(monday.value)+' — '+fullDate(addDays(monday.value,6)))

// Paging changes only the visible week. Picking a date changes the plan in view.
function shift(offset) {
  monday.value = addDays(monday.value,offset*7)
}
function choose(day) {
  selected.value = day
  monday.value = mondayOf(day)
}
function pick(day) {
  choose(day)
  emit('pick',day)
}
const {drag, swipe} = useCalendarSwipe((offset, calendar)=>{
  shift(offset)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    calendar.querySelector('.week').animate([
      {transform:'translateX('+offset*36+'px)',opacity:.55},
      {transform:'translateX(0)',opacity:1}
    ], {duration:170,easing:'ease-out'})
  }
})
</script>

<template>
  <section class="panel calendar" aria-label="Календарь" v-on="swipe">
    <div class="week-nav">
      <button type="button" class="icon" title="Предыдущая неделя" @click="shift(-1)"><ChevronLeft/></button>
      <DatePicker label="Выбрать дату" :today="today" :initial-day="initialDay"
        :model-value="selected" @update:model-value="choose">
        <template #trigger>
          <button type="button" class="date-label" :aria-label="'Выбрать дату, '+period">
            <span aria-live="polite" aria-atomic="true">
              <span class="full">{{weekRange(monday,today)}}</span>
              <span class="brief">{{weekRange(monday,today,true)}}</span>
            </span>
            <ChevronDown :size="16" aria-hidden="true"/>
          </button>
        </template>
      </DatePicker>
      <button type="button" class="icon" title="Следующая неделя" @click="shift(1)"><ChevronRight/></button>
    </div>
    <ToggleGroupRoot type="single" :model-value="selected" orientation="horizontal" class="week" aria-label="Дни недели"
      :style="drag ? {transform:'translateX('+drag+'px)'} : undefined">
      <ToggleGroupItem v-for="d in week" :key="d.key" :value="d.key" :aria-current="d.key===today?'date':undefined"
        @click="pick(d.key)" :title="d.label" :aria-label="d.name+' '+d.label+(opensDay?' · Открыть Мой день':'')">
        {{d.name}}<span :style="{'--angle':d.progress+'%'}"><b>{{d.day}}</b></span>
      </ToggleGroupItem>
    </ToggleGroupRoot>
  </section>
</template>

<style scoped>
.panel.calendar{
  container-type:inline-size;padding:var(--gap-sm) var(--gap-sm) var(--gap-lg);
  touch-action:pan-y pinch-zoom;overflow:hidden;-webkit-user-select:none;user-select:none
}
.week-nav{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center}
.week-nav .icon{width:44px;height:44px;color:var(--muted)}
.date-label{
  width:100%;min-height:44px;border-radius:var(--radius);gap:var(--gap-xs);
  font-size:var(--input);font-weight:750;line-height:1.3;letter-spacing:-.4px
}
.date-label:hover{background:var(--soft)}
.date-label svg{color:var(--muted)}
.brief{display:none}
.week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin-top:6px}
.week button{min-width:0;flex-direction:column;gap:var(--gap-sm);padding:2px 0 6px;color:var(--muted);font-size:var(--caption);border-radius:var(--radius)}
.week span{border-radius:50%;display:grid;place-items:center;width:min(34px,93%);aspect-ratio:1;background:conic-gradient(var(--progress) var(--angle),var(--track) 0)}
.week b{border-radius:50%;display:grid;place-items:center;background:var(--paper);color:var(--ink);width:calc(100% - 6px);aspect-ratio:1;font-size:var(--label);font-weight:650}
.week [aria-pressed=true],.week button:hover{color:var(--accent)}
.week [aria-pressed=true] b{color:var(--accent);background:var(--tint);font-weight:800;box-shadow:inset 0 0 0 2px currentColor}
.week [aria-current=date]{position:relative;color:var(--today);font-weight:800}
.week [aria-current=date]::after{content:'';position:absolute;bottom:-3px;left:calc(50% - 3px);width:6px;height:6px;border-radius:50%;background:var(--today)}
@container(max-width:320px){
  .date-label{font-size:var(--body)}
  .full{display:none}
  .brief{display:inline}
}
</style>
