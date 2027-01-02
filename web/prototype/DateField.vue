<script setup>
import { computed, ref } from 'vue'
import { parseDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent, CalendarRoot, CalendarHeader,
  CalendarHeading, CalendarPrev, CalendarNext, CalendarGrid, CalendarGridHead, CalendarGridBody,
  CalendarGridRow, CalendarHeadCell, CalendarCell, CalendarCellTrigger } from 'reka-ui'
import { Button } from './ui/button'
import { formatDay } from '../src/plan'

defineProps({ label: String, max: String, reka: Boolean })
const date = defineModel({ required:true })
const open = ref(false)
const displayDate = computed(() => formatDay(date.value, {
  day:'numeric', month:'long', year:'numeric'
}).replace(' г.', ''))
function pick(value) {
  date.value = value.toString()
  open.value = false
}
</script>

<template>
  <div class="field">
    <span>{{ label }}</span>
    <PopoverRoot v-model:open="open">
      <PopoverTrigger as-child>
        <component :is="reka?'button':Button" type="button" :variant="reka?undefined:'outline'"
          :class="reka?'box':'w-full justify-start font-normal h-10'" :aria-label="label+', '+displayDate">
          <CalendarDays :size="17"/>{{ displayDate }}
        </component>
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent :class="['popup',reka?'reka':'shad']" :aria-label="label" :side-offset="6" :collision-padding="8">
          <CalendarRoot v-slot="{ grid, weekDays }" locale="ru-RU" :week-starts-on="1" weekday-format="short"
            :model-value="parseDate(date)" :max-value="max?parseDate(max):undefined" prevent-deselect
            @update:model-value="pick">
            <CalendarHeader class="cal-head">
              <CalendarPrev aria-label="Предыдущий месяц"><ChevronLeft :size="18"/></CalendarPrev>
              <CalendarHeading/>
              <CalendarNext aria-label="Следующий месяц"><ChevronRight :size="18"/></CalendarNext>
            </CalendarHeader>
            <CalendarGrid v-for="month in grid" :key="month.value.toString()">
              <CalendarGridHead><CalendarGridRow>
                <CalendarHeadCell v-for="day in weekDays" :key="day">{{ day }}</CalendarHeadCell>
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
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
