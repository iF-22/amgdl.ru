<script setup>
import FormNotice from './ui/FormNotice.vue'
import TextField from './ui/TextField.vue'
import NumberField from './ui/NumberField.vue'
import { computed, ref, nextTick, watch } from 'vue'
import { ArrowLeft, ArrowRight, Check, Plus, SlidersHorizontal, RefreshCw } from 'lucide-vue-next'
import { addDays, formatDay, weekday } from './plan'
import { newIntention } from './guide'
import { actions, initialCheck, hasValue, effectiveStart, feedback, describeTask } from './review'
import { clash, duplicateMessage, matchesUnit } from './measurement'
import { DialogTitle, RadioGroupRoot, RadioGroupItem } from 'reka-ui'
import TimeField from './ui/TimeField.vue'
import TaskReminder from './TaskReminder.vue'
import ChoiceField from './ui/ChoiceField.vue'
import DayPicker from './ui/DayPicker.vue'
import EffortFields from './EffortFields.vue'

const props = defineProps({info:Object, saving:Boolean, save:Function})
const r = props.info
const step = ref(0)
const heading = ref()
const fields = ref()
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
const keeping = computed(()=>draft.value.mode==='keep')
const empty = {days:[],time:''}
const intent = computed(()=>keeping.value ? source.value || empty : draft.value.intention)
const linkedUnit = computed(()=>r.sum && (draft.value.mode==='add' || draft.value.mode==='replace' || !source.value?.effort || matchesUnit(source.value,r.goal)))
watch(draft, ()=>{issue.value=''}, {deep:true})
const options = {keep:Check,edit:SlidersHorizontal,replace:RefreshCw,add:Plus}
const deadline = formatDay(r.nextCheck?.date || addDays(r.next,6))

function choose(mode) {
  const d = draft.value
  d.mode = mode
  if (mode==='edit' || mode==='replace') {
    const {title,time,effort,days} = source.value
    d.intention = {
      title:mode==='replace'?'':title, days:[...days], time, remind:source.value.remind,
      effort:(mode==='edit' && effort) || (r.sum && matchesUnit(source.value,r.goal)) ? {...effort} : null
    }
  } else d.intention = newIntention()
}

async function go(to) {
  issue.value=''
  step.value=to
  await nextTick()
  fields.value.scrollTop=0
  heading.value.focus({preventScroll:true})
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
    if (draft.value.mode==='edit' && intent.value.title===source.value.title && describeTask(intent.value)===describeTask(source.value) && (intent.value.remind!==false)===(source.value.remind!==false)) {
      issue.value='Измените расписание или объём либо выберите «Оставить как есть».'
      return
    }
  }
  if (step.value<2) return go(step.value+1)
  props.save(JSON.parse(JSON.stringify(draft.value)))
}
</script>

<template>
  <form class="weekly" :class="{decision:step===1}" @submit.prevent="proceed">
    <header>
      <div class="eyebrow">Шаг {{step+1}} из 3 · {{formatDay(r.monday)}} — {{formatDay(r.last)}}</div>
      <DialogTitle as-child><h2 tabindex="-1" ref="heading">{{['Что получилось?', 'Что стоит изменить?', 'Как проверим решение?'][step]}}</h2></DialogTitle>
    </header>
    <div ref="fields" class="item-fields">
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
          <NumberField :label="'Ориентир, '+r.unit" v-model="check.expected" placeholder="Не задан"/>
          <NumberField :label="'Результат, '+r.unit" data-initial-focus v-model="check.actual" placeholder="Нет замера"/>
        </div>
        <div class="insight" :class="{feedback:r.canMeasure}" aria-live="polite"><b>{{tip[0]}}</b>{{tip[1]}}</div>
        <TextField multiline label="Что помогло или помешало?" v-model="check.lesson" maxlength="400"
          placeholder="Например, пересказывать текст стало легче, но в диалоге я всё ещё теряюсь."/>
      </template>
      <template v-if="step===1">
        <p>Выберите одно изменение. Так через неделю будет проще понять, что помогло.</p>
        <RadioGroupRoot :model-value="draft.mode" @update:model-value="choose" class="options" aria-label="Решение на неделю">
          <template v-for="(icon,mode) in options" :key="mode">
            <RadioGroupItem v-if="r.available.length || mode==='add' || mode==='keep'" :value="mode">
              <component :is="icon" :size="17"/>{{actions[mode]}}
            </RadioGroupItem>
          </template>
        </RadioGroupRoot>
        <div class="fields">
          <ChoiceField v-if="editing || (keeping && source)" label="Какое действие?" :model-value="draft.sourceId" :options="r.available"
            @update:model-value="draft.sourceId=$event;choose(draft.mode)"/>
          <TextField v-else-if="keeping" label="Действие" disabled placeholder="Нет повторяющихся действий"/>
          <TextField v-if="!keeping && draft.mode!=='edit'" label="Новое действие" required maxlength="130" v-model="intent.title" placeholder="Что я сделаю?"/>
        </div>
        <EffortFields :model-value="intent.effort" @update:model-value="draft.intention.effort=$event"
          :disabled="keeping" :unit="linkedUnit?r.goal.unit:undefined" :required="r.sum && editing && matchesUnit(source,r.goal)"/>
        <TimeField :key="draft.sourceId+draft.mode" :model-value="intent.time" @update:model-value="draft.intention.time=$event" :disabled="keeping"/>
        <TaskReminder :time="intent.time" :model-value="intent.remind" @update:model-value="draft.intention.remind=$event" :disabled="keeping"/>
        <DayPicker :model-value="intent.days" @update:model-value="draft.intention.days=$event" :disabled="keeping"/>
        <p v-if="keeping">Сохраним расписание без изменений.</p>
        <p v-else>Изменения действуют с {{formatDay(start)}}. Старые отметки сохранятся.</p>
      </template>
      <template v-else-if="step===2">
        <div class="evidence">
          <div v-if="editing">Было · {{source.title}}<small>{{describeTask(source)}}</small></div>
          <div v-if="draft.mode!=='keep'">С {{formatDay(start)}} · {{intent.title}}<small>{{describeTask(intent)}}</small></div>
          <div v-else>Расписание останется без изменений.</div>
        </div>
        <TextField multiline label="Что хочу проверить?" v-model="check.adjust" maxlength="400"
          placeholder="Если буду практиковать диалог, смогу дольше говорить без подсказок."/>
        <NumberField v-if="r.nextCheck" :label="'Ориентир к '+deadline+', '+r.unit+' · по желанию'"
          v-model="draft.nextExpected" :placeholder="hasValue(check.actual)?'Сейчас '+check.actual:'Ожидаемый результат'"/>
        <p>Через неделю в «Итогах» вы увидите своё решение и сможете его пересмотреть.</p>
      </template>
    </div>
    <FormNotice v-model="issue"/>
    <div class="actions">
      <button v-if="step" type="button" :disabled="saving" @click="go(step-1)"><ArrowLeft :size="16"/>Назад</button>
      <button class="primary" :disabled="saving">{{step===2?'Сохранить решение':'Далее'}}<ArrowRight v-if="step!==2"/></button>
    </div>
  </form>
</template>

<style scoped>
header{display:grid;gap:9px;padding:var(--pad) var(--pad) 0}
.item-fields{container-type:inline-size}
.decision .item-fields{gap:13px}
.decision .item-fields>p:last-of-type{min-height:3em}
.actions{background:var(--paper);padding:12px var(--pad);border-top:1px solid var(--line)}
.weekly h2{outline:none;padding-right:0}
.eyebrow{font-size:14px;color:var(--accent);padding-right:24px}
.title{font-size:14px;margin-top:-5px;color:var(--muted)}
.evidence,.insight{display:grid;gap:8px;border-radius:14px;padding:15px 16px;font-weight:500;line-height:1.55;background:var(--soft)}
.evidence b,.evidence small{display:block;font-size:14px;font-weight:700}
.insight{background:color-mix(in srgb,var(--accent) 8%,var(--paper));gap:4px}
.feedback{min-height:calc(34px + 3lh);align-content:start}
@container(max-width:440px){.feedback{min-height:calc(34px + 4lh)}}
@container(max-width:340px){.feedback{min-height:calc(34px + 5lh)}}
@container(max-width:285px){.feedback{min-height:calc(34px + 6lh)}}
.options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.options button{border:1px solid var(--line);border-radius:12px;justify-content:start;padding:12px;text-align:left;font-size:14px}
.options button[aria-checked=true]{color:var(--accent);border-color:currentColor;background:color-mix(in srgb,var(--accent) 7%,var(--paper))}
@media(max-width:480px){
  .options button{padding:9px 7px;gap:5px;font-size:13px;line-height:1.35;min-height:48px}
  .options button svg{display:none}
}
</style>
