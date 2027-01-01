<script setup>
import { computed } from 'vue'
import { RadioGroupRoot, RadioGroupItem } from 'reka-ui'
import { Sigma, CalendarCheck, Repeat2 } from 'lucide-vue-next'
import { automatic, defaultCheck, frequencies } from './measurement'
import DatePicker from './ui/DatePicker.vue'
import ChoiceField from './ui/ChoiceField.vue'

const goal = defineModel({required:true})
const props = defineProps({today:String, editing:Boolean, measured:Boolean, current:Number})
const sum = computed(()=>automatic(goal.value))
const options = Object.entries(frequencies).map(([id,title])=>({id,title}))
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
      <RadioGroupRoot :model-value="goal.mode" @update:model-value="select" class="methods" aria-label="Как измерять результат">
        <RadioGroupItem value="sum"><Sigma :size="18"/>Сумма действий</RadioGroupItem>
        <RadioGroupItem value="manual"><CalendarCheck :size="18"/>Отдельный замер</RadioGroupItem>
      </RadioGroupRoot>
      <p class="hint">{{sum?'Складываем объём выполненных действий.':'При проверке вы вводите результат сами.'}}</p>
    </div>
    <div class="amounts">
      <label v-if="editing && (sum || !measured)">{{sum?'До учёта':'На старте'}}<input type="number" step="any" min="0" max="1000000000" required v-model.number="goal.baseline"></label>
      <label v-else-if="!editing">Сейчас<input type="number" step="any" min="0" max="1000000000" required v-model.number="goal.value" placeholder="0"></label>
      <label>Цель<input type="number" step="any" min="0" max="1000000000" required v-model.number="goal.target" :placeholder="sum?'300':'20'"></label>
      <label>Единица<input required v-model.trim="goal.unit" pattern=".*\S.*" maxlength="16" :placeholder="sum?'страниц':'минут'"></label>
    </div>
    <p v-if="editing && sum && current!=null" class="hint total">С учётом записей по действиям получится {{current}} {{goal.unit}}.</p>
    <DatePicker label="Срок цели" :model-value="goal.due" :min="min" @update:model-value="changeDue"/>
    <div v-if="!sum" class="schedule">
      <ChoiceField label="Частота проверок" :options="options" :model-value="goal.frequency" @update:model-value="setDate"><Repeat2 :size="17"/></ChoiceField>
      <DatePicker v-if="goal.frequency!=='event'" label="Первая проверка" v-model="goal.firstCheck" :min="min" :max="goal.due"/>
      <p v-else class="hint">Вносите результат, когда он изменится.</p>
    </div>
  </div>
</template>

<style scoped>
.measurement-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space);container-type:inline-size}
.methods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:4px;gap:4px;border-radius:16px;background:var(--soft)}
.methods button{font-size:14px;font-weight:700;line-height:1.3;min-height:42px;padding:6px;border-radius:12px;color:var(--muted)}
.methods button:hover{color:var(--ink)}
.methods button[aria-checked=true]{color:var(--accent);background:var(--paper);box-shadow:0 1px 5px #121e3218,0 0 0 1px #121e3205}
.amounts,.schedule{display:flex;align-items:end;gap:14px}
.amounts label,.schedule .field{flex:1}
.schedule .hint{align-self:center;flex:1}
.total{margin-top:calc(7px - var(--space))}
@container (max-width:410px) {
  .amounts,.schedule{gap:9px}
  .methods button{gap:5px}
  .schedule :deep(.control){font-size:14px;gap:5px;padding-inline:9px}
  .schedule :deep(.control svg:first-child){display:none}
}
@container (max-width:372px) {
  .methods button{font-size:13px;padding:5px 2px}
  .methods svg{width:16px}
}
@container (max-width:314px) {
  .methods svg{display:none}
  .schedule{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space)}
  .schedule :deep(.control svg:first-child){display:block}
}
</style>
