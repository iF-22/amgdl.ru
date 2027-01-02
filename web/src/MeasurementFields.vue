<script setup>
import { computed } from 'vue'
import OptionGroup from './ui/OptionGroup.vue'
import { Sigma, CalendarCheck } from 'lucide-vue-next'
import { automatic, defaultCheck } from './measurement'
import DatePicker from './ui/DatePicker.vue'
import TextField from './ui/TextField.vue'
import NumberField from './ui/NumberField.vue'
import FrequencyField from './FrequencyField.vue'
import { quantity } from './format'

const goal = defineModel({required:true})
const props = defineProps({today:String, editing:Boolean, measured:Boolean, current:Number, hasActions:Boolean})
const sum = computed(()=>automatic(goal.value))
const methods = [
  {id:'sum',title:'Сумма действий',icon:Sigma},
  {id:'manual',title:'Отдельный замер',icon:CalendarCheck}
]
const min = computed(()=>props.editing ? undefined : props.today)
function setDate(frequency) {
  const g=goal.value
  g.frequency=frequency
  g.firstCheck=defaultCheck(props.today,frequency,g.due)
}
function changeDue(day) {
  goal.value.due=day
  if (goal.value.firstCheck>day) setDate(goal.value.frequency)
}
function select(mode) {
  const g=goal.value
  g.mode=mode
  if (mode==='manual' && !g.firstCheck) setDate(g.frequency || 'week')
}
</script>

<template>
  <div class="measurement-fields">
    <div class="field">
      <span v-if="editing">Как измерять результат?</span>
      <OptionGroup :model-value="goal.mode" @update:model-value="select" class="methods" label="Как измерять результат" :options="methods"/>
      <p class="hint">{{sum?'Складываем записи по действиям.':'Вы сами записываете результат.'}}</p>
    </div>
    <div class="amounts">
      <NumberField v-if="editing && (sum || !measured)" :label="sum?'До учёта':'На старте'" :max="1000000000" required v-model="goal.baseline"/>
      <NumberField v-else label="Сейчас" :max="1000000000" :disabled="editing" required v-model="goal.value" placeholder="0"/>
      <NumberField name="target" label="Цель" :max="1000000000" required v-model="goal.target" :placeholder="sum?'300':'20'"/>
      <TextField label="Единица" required v-model="goal.unit" pattern=".*\S.*" maxlength="16" :placeholder="sum?'страниц':'минут'"/>
    </div>
    <div class="schedule">
      <DatePicker class="due-date" label="Срок цели" :model-value="goal.due" :min="min" @update:model-value="changeDue"/>
      <DatePicker v-if="!sum && goal.frequency!=='event'" class="first-check" label="Первая проверка" v-model="goal.firstCheck" :min="min" :max="goal.due"/>
    </div>
    <FrequencyField v-if="!sum" :model-value="goal.frequency" @update:model-value="setDate"/>
    <div v-else class="summary">
      <div v-if="editing" class="total" aria-live="polite">Итого · {{quantity(current,goal.unit)}}</div>
      <p v-if="editing" class="hint">{{hasActions?'Суммируем в единицах цели.':'Нет действий в этих единицах.'}}</p>
      <p v-else class="hint">На следующем шаге укажите, сколько планируете делать за день.</p>
    </div>
  </div>
</template>

<style scoped>
.measurement-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space);container-type:inline-size}
.amounts,.schedule{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:end;gap:var(--gap-md)}
.summary{display:grid;align-content:center;gap:var(--gap-sm);border-radius:var(--radius);padding:var(--gap-lg);background:var(--soft);
  min-height:calc(1.45 * var(--label) + 2 * var(--control-height) + 2 * var(--gap-sm))}
.summary .hint{line-height:20px}
.total{font-size:var(--body);font-weight:700;line-height:20px;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@container (max-width:410px) {
  .amounts,.schedule{gap:9px}
  .schedule :deep(.control){font-size:var(--label);gap:5px;padding-inline:9px}
}
@container (max-width:314px) {
  .amounts,.schedule{gap:6px}
}
</style>
