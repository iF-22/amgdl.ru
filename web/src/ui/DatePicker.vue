<script setup>
import { computed, ref } from 'vue'
import { parseDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { CalendarRoot, CalendarHeader, CalendarHeading, CalendarPrev, CalendarNext, CalendarGrid,
  CalendarGridHead, CalendarGridBody, CalendarGridRow, CalendarHeadCell, CalendarCell, CalendarCellTrigger } from 'reka-ui'
import { formatDay } from '../plan'
import Modal from './Modal.vue'

const props = defineProps({label:String, min:String, max:String, disabled:Boolean, caption:String})
const date = defineModel({type:String, required:true})
const open = ref(false)
const display = computed(()=>props.caption || (date.value
  ? formatDay(date.value,{day:'numeric',month:'long',year:'numeric'}).replace(' г.','') : 'Укажите дату'))
const outOfRange = computed(()=>!date.value || (props.min && date.value<props.min) || (props.max && date.value>props.max))
function pick(day) {
  date.value = day.toString()
  open.value = false
}
</script>

<template>
  <div :class="caption?'period':'field'">
    <span v-if="!caption">{{label}}</span>
    <Modal v-model:open="open" :title="label" size="picker">
      <template #trigger>
        <button type="button" :class="caption?'date-label':'control'" :disabled="disabled"
          :aria-label="label+', '+display" :aria-invalid="!!outOfRange">
          <CalendarDays :size="17"/>{{display}}
        </button>
      </template>
      <CalendarRoot v-slot="{grid,weekDays}" locale="ru-RU" :week-starts-on="1" weekday-format="short"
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
                <CalendarCellTrigger class="cal-day" :day="day" :month="month.value"/>
              </CalendarCell>
            </CalendarGridRow>
          </CalendarGridBody>
        </CalendarGrid>
      </CalendarRoot>
    </Modal>
  </div>
</template>

<style scoped>
.date-label{font-weight:700;min-height:36px}
.cal-head{display:flex;align-items:center;justify-content:space-between;font-size:16px;font-weight:700}
.cal-head :not(button)::first-letter{text-transform:uppercase}
table{width:100%;table-layout:fixed;border-spacing:0;text-align:center;font-size:15px;font-variant-numeric:tabular-nums}
th{height:36px;font-size:14px;color:var(--muted);font-weight:600}
td{padding:1px}
.cal-day{display:grid;place-items:center;aspect-ratio:1;border-radius:12px;cursor:pointer}
.cal-day[data-outside-view],.cal-day[data-disabled]{color:var(--muted);opacity:.5}
.cal-day[data-disabled]{cursor:default}
.cal-day:not([data-disabled],[data-selected]):hover{background:var(--soft)}
.cal-day[data-today]{box-shadow:inset 0 0 0 1px var(--accent)}
.cal-day[data-selected]{background:var(--red);color:white}
.cal-day:focus-visible{outline:2px solid var(--ink)}
@media(max-width:540px){.date-label svg{display:none}}
</style>
