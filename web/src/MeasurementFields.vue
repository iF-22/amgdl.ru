<script setup>
import { computed } from 'vue'
import { RadioGroupRoot, RadioGroupItem } from 'reka-ui'
import { Sigma, CalendarCheck, Repeat2 } from 'lucide-vue-next'
import { automatic, defaultCheck, frequencies } from './measurement'
import DatePicker from './ui/DatePicker.vue'
import TextField from './ui/TextField.vue'
import NumberField from './ui/NumberField.vue'
import ChoiceField from './ui/ChoiceField.vue'

const goal = defineModel({required:true})
const props = defineProps({today:String, editing:Boolean, measured:Boolean, current:Number, hasActions:Boolean})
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
      <p class="hint">{{sum?'Складываем записи по действиям.':'Вы сами записываете результат.'}}</p>
    </div>
    <div class="amounts">
      <NumberField v-if="editing && (sum || !measured)" :label="sum?'До учёта':'На старте'" :max="1000000000" required v-model="goal.baseline"/>
      <NumberField v-else label="Сейчас" :max="1000000000" :disabled="editing" required v-model="goal.value" placeholder="0"/>
      <NumberField label="Цель" :max="1000000000" required v-model="goal.target" :placeholder="sum?'300':'20'"/>
      <TextField label="Единица" required v-model="goal.unit" pattern=".*\S.*" maxlength="16" :placeholder="sum?'страниц':'минут'"/>
    </div>
    <DatePicker label="Срок цели" :model-value="goal.due" :min="min" @update:model-value="changeDue"/>
    <div v-if="!sum" class="schedule">
      <ChoiceField label="Частота проверок" :options="options" :model-value="goal.frequency" @update:model-value="setDate"><Repeat2 :size="17"/></ChoiceField>
      <DatePicker v-if="goal.frequency!=='event'" label="Первая проверка" v-model="goal.firstCheck" :min="min" :max="goal.due"/>
      <p v-else class="hint">Вносите результат, когда он изменится.</p>
    </div>
    <div v-else class="summary">
      <div v-if="editing" class="total" aria-live="polite">Итого · {{current?.toLocaleString('ru-RU',{maximumFractionDigits:6}) ?? '—'}} {{goal.unit}}</div>
      <p v-if="editing" class="hint">{{hasActions?'Суммируем в единицах цели.':'Нет действий в этих единицах.'}}</p>
      <p v-else class="hint">На следующем шаге укажите, сколько планируете делать за день.</p>
    </div>
  </div>
</template>

<style scoped>
.measurement-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space);container-type:inline-size}
.methods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:4px;gap:4px;border-radius:16px;background:var(--soft)}
.methods button{font-size:14px;font-weight:700;line-height:1.3;min-height:42px;padding:6px;border-radius:12px;color:var(--muted)}
.methods button:hover{color:var(--ink)}
.methods button[aria-checked=true]{color:var(--accent);background:var(--paper);box-shadow:0 1px 5px #121e3218,0 0 0 1px #121e3205}
.amounts,.schedule{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:end;gap:14px}
.schedule,.summary{min-height:74px}
.schedule .hint{align-self:center}
.summary{display:grid;align-content:center;gap:3px;border-radius:12px;padding:4px 12px;background:var(--soft)}
.summary .hint{line-height:20px}
.total{font-size:15px;font-weight:700;line-height:20px;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@container (max-width:410px) {
  .amounts,.schedule{gap:9px}
  .methods button{gap:5px}
  .schedule :deep(.control){font-size:14px;gap:5px;padding-inline:9px}
  .schedule :deep([role=combobox] svg:first-child){display:none}
}
@container (max-width:372px) {
  .methods button{font-size:13px;padding:5px 2px}
  .methods svg{width:16px}
}
@container (max-width:314px) {
  .methods svg{display:none}
  .amounts,.schedule{gap:6px}
}
</style>
