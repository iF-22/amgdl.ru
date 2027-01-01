<script setup>
import { computed } from 'vue'
import { Sigma, CalendarCheck } from 'lucide-vue-next'
import { automatic, defaultCheck, frequencies } from './measurement'
const goal = defineModel({required:true})
const props = defineProps({today:String, editing:Boolean, measured:Boolean, current:Number})
const sum = computed(()=>automatic(goal.value))
function setDate() {
  const g=goal.value
  g.firstCheck=defaultCheck(props.today,g.frequency,g.due)
}
function select(mode) {
  const g=goal.value
  if (mode===g.mode) return
  g.mode=mode
  if (mode==='manual') {
    g.frequency ||= 'week'
    if (!g.firstCheck) setDate()
  }
}
</script>

<template>
  <div class="measurement-fields">
    <div class="methods" role="group" aria-label="Как измерять результат">
      <button type="button" :aria-pressed="sum" @click="select('sum')"><Sigma :size="19"/>Сумма действий</button>
      <button type="button" :aria-pressed="!sum" @click="select('manual')"><CalendarCheck :size="19"/>Отдельный замер</button>
    </div>
    <p class="explain" v-if="sum">Например, записывайте, сколько страниц прочли за день. Мы сложим записи и покажем, сколько прочитано за всё время.</p>
    <p class="explain" v-else>Например, вы занимаетесь английским каждый день, а раз в месяц проверяете, сколько минут можете говорить без переводчика.</p>
    <div class="fields">
      <label v-if="editing && (sum || !measured)">{{sum?'До учёта':'На старте'}}<input type="number" step="any" min="0" max="1000000000" required v-model.number="goal.baseline"></label>
      <label v-else-if="!editing">{{sum?'Уже есть':'Сейчас'}}<input type="number" step="any" min="0" max="1000000000" required v-model.number="goal.value" placeholder="0"></label>
      <label>Цель<input type="number" step="any" min="0" max="1000000000" required v-model.number="goal.target" :placeholder="sum?'300':'20'"></label>
      <label>Единица<input required v-model.trim="goal.unit" pattern=".*\S.*" maxlength="16" :placeholder="sum?'страниц':'минут'"></label>
    </div>
    <p v-if="editing && sum" class="explain">К значению «До учёта» добавим все записи по отмеченным действиям в единицах цели. Получится {{current}} {{goal.unit}}.</p>
    <label>Срок цели<input type="date" required v-model="goal.due" :min="editing?undefined:today" @change="goal.firstCheck && goal.firstCheck>goal.due && setDate()"></label>
    <template v-if="!sum">
      <label>Как часто проверять результат?
        <select v-model="goal.frequency" @change="setDate"><option v-for="(label,key) in frequencies" :key="key" :value="key">{{label}}</option></select>
      </label>
      <label v-if="goal.frequency!=='event'">Дата первой проверки<input type="date" required :max="goal.due" :min="editing?undefined:today" v-model="goal.firstCheck"></label>
      <p v-else class="explain">Вносите текущий результат, когда он изменится. Например, после каждой прочитанной книги.</p>
    </template>
  </div>
</template>

<style scoped>
.measurement-fields{display:grid;gap:15px;min-width:0}
.methods{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.methods button{border:1px solid var(--line);border-radius:12px;padding:12px 8px;font-size:14px}
.methods button[aria-pressed=true]{color:var(--accent);border-color:currentColor;background:color-mix(in srgb,var(--accent) 6%,var(--paper))}
.explain{color:var(--muted);font-size:14px;line-height:1.55;font-weight:500}
label{display:grid;gap:6px;min-width:0;font-size:14px;font-weight:650}
.fields{align-items:end;flex-wrap:nowrap}
input,select{padding:10px}
@media(max-width:480px){.methods button{font-size:13px;flex-direction:column}.fields{gap:7px}.fields label{font-size:12px}}
</style>
