<script setup>
import { computed, ref, useId } from 'vue'
import { parseDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { Label, CalendarRoot, CalendarHeader, CalendarHeading, CalendarPrev, CalendarNext, CalendarGrid,
  CalendarGridHead, CalendarGridBody, CalendarGridRow, CalendarHeadCell, CalendarCell, CalendarCellTrigger } from 'reka-ui'
import { formatDay } from '../plan'
import Modal from './Modal.vue'

const props = defineProps({label:String, min:String, max:String, disabled:Boolean, caption:String})
const date = defineModel({type:String, required:true})
const open = ref(false)
const id = useId()
const display = computed(()=>props.caption || (date.value
  ? formatDay(date.value,{day:'numeric',month:'long',year:'numeric'}).replace(' г.','') : 'Укажите дату'))
const shortDate = computed(()=>date.value && formatDay(date.value,{day:'2-digit',month:'2-digit',year:'numeric'}))
const outOfRange = computed(()=>!date.value || (props.min && date.value<props.min) || (props.max && date.value>props.max))
function pick(day) {
  date.value = day.toString()
  open.value = false
  document.getElementById(id)?.dispatchEvent(new Event('input',{bubbles:true}))
}
</script>

<template>
  <div :class="caption?'period':'field'">
    <Label v-if="!caption" :for="id">{{label}}</Label>
    <Modal v-model:open="open" :title="label" size="picker">
      <template #trigger>
        <button type="button" :id="id" :class="caption?'date-label':'control'" :disabled="disabled"
          :aria-label="label+', '+display" :aria-invalid="!!outOfRange">
          <CalendarDays :size="17"/><span class="long-date">{{display}}</span>
          <span v-if="!caption" class="short-date">{{shortDate || display}}</span>
        </button>
      </template>
      <CalendarRoot v-slot="{grid,weekDays}" locale="ru-RU" :week-starts-on="1" weekday-format="short" fixed-weeks :calendar-label="label"
        :model-value="date?parseDate(date):null" :min-value="min?parseDate(min):undefined"
        :max-value="max?parseDate(max):undefined" prevent-deselect @update:model-value="pick">
        <CalendarHeader class="cal-head">
          <CalendarPrev class="icon" aria-label="Предыдущий месяц"><ChevronLeft/></CalendarPrev>
          <CalendarHeading/>
          <CalendarNext class="icon" aria-label="Следующий месяц"><ChevronRight/></CalendarNext>
        </CalendarHeader>
        <CalendarGrid v-for="month in grid" :key="month.value.toString()">
          <CalendarGridHead><CalendarGridRow>
            <CalendarHeadCell v-for="day in weekDays" :key="day">{{day}}</CalendarHeadCell>
          </CalendarGridRow></CalendarGridHead>
          <CalendarGridBody>
            <CalendarGridRow v-for="week in month.rows" :key="week[0].toString()">
              <CalendarCell v-for="day in week" :key="day.toString()" :date="day">
                <CalendarCellTrigger class="cal-day choice flat" :day="day" :month="month.value"/>
              </CalendarCell>
            </CalendarGridRow>
          </CalendarGridBody>
        </CalendarGrid>
      </CalendarRoot>
    </Modal>
  </div>
</template>

<style scoped>
.field{container-type:inline-size}
.date-label{width:100%;font-weight:700;height:38px;line-height:1.35}
.control{white-space:nowrap;font-variant-numeric:tabular-nums}
.short-date{display:none}
@container(max-width:205px){
  .control .long-date{display:none}
  .short-date{display:inline}
  .control{font-size:var(--body);gap:7px;padding-inline:9px}
}
@container(max-width:139px){.control svg{display:none}}
.cal-head{display:flex;align-items:center;justify-content:space-between;font-size:var(--input);font-weight:700}
.cal-head :not(button)::first-letter{text-transform:uppercase}
table{width:100%;table-layout:fixed;border-spacing:0;text-align:center;font-size:var(--body);font-variant-numeric:tabular-nums}
th{height:36px;font-size:var(--label);color:var(--muted);font-weight:600}
td{padding:1px}
.cal-day{display:grid;place-items:center;height:var(--control-height);border-radius:var(--radius);cursor:pointer}
.cal-day[data-outside-view],.cal-day[data-disabled]{color:var(--muted);opacity:.5}
.cal-day[data-disabled]{cursor:default}
.cal-day:not([data-disabled],[data-selected]):hover{background:var(--soft)}
.cal-day[data-today]{position:relative;text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--today);text-decoration-thickness:2px}
.cal-day:focus-visible{outline:2px solid var(--ink)}
/* A touch picker can open before the previous field's keyboard has closed. */
@media not (any-pointer:coarse){
  .cal-day{height:clamp(28px,calc((100dvh - 200px) / 6),46px)}
  @media(max-height:460px){th{height:24px}.cal-head{height:32px}}
}
@media(max-width:540px){.date-label svg{display:none}}
</style>
