<script setup>
import { computed, ref, nextTick } from 'vue'
import { ArrowLeft, ArrowRight, Check, Plus, SlidersHorizontal, RefreshCw } from 'lucide-vue-next'
import { addDays, formatDay, weekday, weekdays } from './plan'
import { newIntention } from './guide'
import { actions, initialCheck, hasValue, effectiveStart, feedback, describeTask } from './review'
import { clash, duplicateMessage, matchesUnit } from './measurement'
import EffortFields from './EffortFields.vue'

const props = defineProps({info:Object, saving:Boolean, save:Function})
const r = props.info
const step = ref(0)
const heading = ref()
const issue = ref('')
const draft = ref({
  mode:'keep', sourceId:r.available[0]?.id, check:initialCheck(r), nextExpected:r.nextCheck?.expected ?? '',
  intention:newIntention()
})
const check = draft.value.check
const tip = computed(()=>feedback(r,check.actual,check.expected))
const source = computed(()=>r.available.find(t=>t.id===draft.value.sourceId))
const editing = computed(()=>['edit','replace'].includes(draft.value.mode))
const start = computed(()=>effectiveStart(editing.value ? source.value : null,r.start))
const intent = computed(()=>draft.value.intention)
const options = {keep:Check,edit:SlidersHorizontal,replace:RefreshCw,add:Plus}
const deadline = formatDay(r.nextCheck?.date || addDays(r.next,6))

function choose(mode) {
  issue.value = ''
  const d = draft.value
  d.mode = mode
  if (mode==='edit' || mode==='replace') {
    const {title,time,effort,days} = source.value
    d.intention = {
      title:mode==='replace'?'':title, days:[...days], time,
      effort:(mode==='edit' && effort) || (r.sum && matchesUnit(source.value,r.goal)) ? {...effort} : null
    }
  } else d.intention = newIntention()
}

async function go(to) {
  issue.value=''
  step.value=to
  await nextTick()
  heading.value.focus({preventScroll:true})
  heading.value.closest('dialog').scrollTop=0
}
function proceed() {
  if (step.value===1 && draft.value.mode!=='keep') {
    if (start.value>addDays(r.next,6)) {
      issue.value='На эти даты уже есть отметки. Оставьте действие или добавьте отдельное действие.'
      return
    }
    if (!intent.value.title.trim() || !intent.value.days.some(d=>d>=weekday(start.value))) {
      issue.value='Укажите действие и выберите хотя бы один день с начала действия нового плана до воскресенья.'
      return
    }
    const candidate={...intent.value,goal:r.goal.id,start:start.value}
    if (r.tasks.some(t=>(!editing.value || t.id!==source.value.id) && clash(t,candidate))) {
      issue.value=duplicateMessage
      return
    }
    if (draft.value.mode==='edit' && intent.value.title===source.value.title && describeTask(intent.value)===describeTask(source.value)) {
      issue.value='Измените расписание или объём либо выберите «Оставить как есть».'
      return
    }
  }
  if (step.value<2) return go(step.value+1)
  props.save(JSON.parse(JSON.stringify(draft.value)))
}
</script>

<template>
  <form class="weekly" @submit.prevent="proceed">
    <div class="eyebrow">Шаг {{step+1}} из 3 · {{formatDay(r.monday)}} — {{formatDay(r.last)}}</div>
    <h2 tabindex="-1" ref="heading">{{['Что получилось?', 'Что стоит изменить?', 'Как проверим решение?'][step]}}</h2>
    <div class="title">{{r.goal.title}}</div>
    <template v-if="step===0">
      <div v-if="r.experiment" class="insight"><b>Что решили проверить</b>{{r.experiment}}</div>
      <div class="evidence">
        <div v-if="hasValue(r.before)">{{r.sum?'К началу недели':r.prior?'Прошлый замер':'На старте'}} · <b>{{r.before}} {{r.unit}}</b></div>
        <div v-for="row in r.rows" :key="row.task.id">
          {{row.task.title}}
          <b v-if="row.effort">{{row.effort.actual}} из {{row.effort.target}} {{row.effort.unit}}</b>
          <b v-else>{{row.count}} из {{row.days}} раз</b>
        </div>
      </div>
      <p v-if="r.ongoing">Неделя ещё идёт. В плане учтены все дни до воскресенья.</p>
      <p v-if="r.sum">Всего по цели · {{check.actual}} из {{r.goal.target}} {{r.unit}}</p>
      <p v-else-if="!r.canMeasure && r.scheduledDate">Следующий замер · {{formatDay(r.scheduledDate)}}</p>
      <div v-if="r.canMeasure" class="fields">
        <label>Ориентир, {{r.unit}}<input type="number" step="any" min="0" v-model.number="check.expected" placeholder="Не задан"></label>
        <label>Результат, {{r.unit}}<input autofocus type="number" step="any" min="0" v-model.number="check.actual" placeholder="Нет замера"></label>
      </div>
      <div class="insight" aria-live="polite"><b>{{tip[0]}}</b>{{tip[1]}}</div>
      <label>Что помогло или помешало?
        <textarea v-model.trim="check.lesson" maxlength="400" placeholder="Например, пересказывать текст стало легче, но в диалоге я всё ещё теряюсь."></textarea>
      </label>
    </template>
    <template v-if="step===1">
      <p>Выберите одно изменение. Так через неделю будет проще понять, что помогло.</p>
      <div class="options">
        <template v-for="(icon,mode) in options" :key="mode">
          <button v-if="r.available.length || mode==='add' || mode==='keep'" type="button" :aria-pressed="mode===draft.mode"
            @click="mode!==draft.mode && choose(mode)">
            <component :is="icon" :size="17"/>{{actions[mode]}}
          </button>
        </template>
      </div>
      <label v-if="editing">Какое действие?
        <select v-model="draft.sourceId" @change="choose(draft.mode)">
          <option v-for="t in r.available" :key="t.id" :value="t.id">{{t.title}}</option>
        </select>
      </label>
      <template v-if="draft.mode!=='keep'">
        <label v-if="draft.mode!=='edit'">Новое действие
          <input required maxlength="130" v-model.trim="intent.title" placeholder="Обсудить прошедший день с собеседником">
        </label>
        <EffortFields v-model="intent.effort" :unit="r.sum && (!intent.effort || matchesUnit(intent,r.goal))?r.goal.unit:undefined"
          :required="r.sum && editing && matchesUnit(source,r.goal)"/>
        <label>Время<input type="time" v-model="intent.time"></label>
        <div class="choices">
          <button v-for="(name,i) in weekdays" :key="i" type="button" :aria-pressed="intent.days.includes(i)" :class="{picked:intent.days.includes(i)}"
            @click="intent.days=intent.days.includes(i)?intent.days.filter(d=>d!==i):[...intent.days,i]">{{name}}</button>
        </div>
        <p>Новое расписание действует с {{formatDay(start)}} до следующего изменения. Старые отметки сохранятся.</p>
      </template>
      <p v-else-if="r.check.decision">Сохраним уже запланированное расписание.</p>
    </template>
    <template v-else-if="step===2">
      <div class="evidence">
        <div v-if="editing">Было · {{source.title}}<small>{{describeTask(source)}}</small></div>
        <div v-if="draft.mode!=='keep'">С {{formatDay(start)}} · {{intent.title}}<small>{{describeTask(intent)}}</small></div>
        <div v-else>Расписание останется без изменений.</div>
      </div>
      <label>Что хочу проверить?
        <textarea v-model.trim="check.adjust" maxlength="400" placeholder="Если буду практиковать диалог, смогу дольше говорить без подсказок."></textarea>
      </label>
      <label v-if="r.nextCheck">Ориентир к {{deadline}}, {{r.unit}} · по желанию
        <input type="number" step="any" min="0" v-model.number="draft.nextExpected" :placeholder="hasValue(check.actual)?'Сейчас '+check.actual:'Ожидаемый результат'">
      </label>
      <p>Через неделю в «Итогах» вы увидите своё решение и сможете его пересмотреть.</p>
    </template>
    <div v-if="issue" class="danger" role="alert">{{issue}}</div>
    <div class="actions">
      <button v-if="step" type="button" :disabled="saving" @click="go(step-1)"><ArrowLeft :size="16"/>Назад</button>
      <button class="primary" :disabled="saving">{{step===2?'Сохранить решение':'Далее'}}<ArrowRight v-if="step!==2"/></button>
    </div>
  </form>
</template>

<style scoped>
.weekly h2{outline:none;padding-right:0}
.eyebrow{font-size:13px;color:var(--accent);padding-right:24px}
.title{font-size:15px;margin-top:-10px;color:var(--muted)}
.evidence,.insight{display:grid;gap:8px;border-radius:14px;padding:15px 16px;font-weight:500;line-height:1.55;background:var(--soft)}
.evidence b,.evidence small{display:block;font-size:13px;font-weight:700}
.insight{background:color-mix(in srgb,var(--accent) 8%,var(--paper));gap:4px}
.options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.options button{border:1px solid var(--line);border-radius:12px;justify-content:start;padding:12px;text-align:left;font-size:13px}
.options button[aria-pressed=true]{color:var(--accent);border-color:currentColor;background:color-mix(in srgb,var(--accent) 7%,var(--paper))}
@media(max-width:480px){.options{grid-template-columns:1fr}}
</style>
