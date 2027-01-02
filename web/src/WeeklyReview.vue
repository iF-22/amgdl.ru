<script setup>
import { numberText, quantity, progressText } from './format'
import PlanForm from './ui/PlanForm.vue'
import TextField from './ui/TextField.vue'
import NumberField from './ui/NumberField.vue'
import { computed, ref, nextTick, watch } from 'vue'
import { ArrowLeft, ArrowRight, Check, Plus, SlidersHorizontal, RefreshCw } from 'lucide-vue-next'
import { addDays, formatDay, weekday } from './plan'
import { newIntention } from './guide'
import { actions, initialCheck, hasValue, effectiveStart, feedback, describeTask } from './review'
import { clash, duplicateMessage, matchesUnit } from './measurement'
import { DialogTitle } from 'reka-ui'
import OptionGroup from './ui/OptionGroup.vue'
import ChoiceField from './ui/ChoiceField.vue'
import TaskFields from './TaskFields.vue'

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
const keeping = computed(()=>draft.value.mode==='keep')
const intent = computed(()=>draft.value.intention)
const linkedUnit = computed(()=>r.sum && (draft.value.mode==='add' || draft.value.mode==='replace' || !source.value?.effort || matchesUnit(source.value,r.goal)))
watch([()=>draft.value.mode,()=>draft.value.sourceId], ()=>{issue.value=''})
const options = Object.entries({keep:Check,edit:SlidersHorizontal,replace:RefreshCw,add:Plus})
  .filter(([id])=>r.available.length || id==='add' || id==='keep')
  .map(([id,icon])=>({id,icon,title:actions[id]}))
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
  heading.value.closest('.modal').scrollTop=0
  heading.value.focus({preventScroll:true})
}
function proceed(report) {
  if (step.value===1 && draft.value.mode!=='keep') {
    if (start.value>addDays(r.next,6)) {
      return report('На эти даты уже есть отметки. Оставьте действие или добавьте отдельное действие.')
    }
    if (!intent.value.title.trim()) return report('Введите название действия.', '[name=intention]')
    const dayIssue = ()=>intent.value.days.some(d=>d>=weekday(start.value))
      ? '' : 'Выберите хотя бы один день с начала нового плана до воскресенья.'
    if (dayIssue()) return report(dayIssue(), '.weekdays button', dayIssue)
    const scheduleIssue = ()=>{
      const candidate={...intent.value,goal:r.goal.id,start:start.value}
      if (r.tasks.some(t=>(!editing.value || t.id!==source.value.id) && clash(t,candidate))) return duplicateMessage
      if (draft.value.mode==='edit' && intent.value.title===source.value.title && describeTask(intent.value)===describeTask(source.value) && (intent.value.remind!==false)===(source.value.remind!==false))
        return 'Измените расписание или объём либо выберите «Оставить как есть».'
      return ''
    }
    const message = scheduleIssue()
    if (message) return report(message, undefined, scheduleIssue)
  }
  if (step.value<2) return go(step.value+1)
  props.save(JSON.parse(JSON.stringify(draft.value)))
}
</script>

<template>
  <PlanForm v-model:error="issue" class="weekly" @submit="proceed">
    <template #heading>
      <div class="eyebrow">Шаг {{step+1}} из 3 · {{formatDay(r.monday)}} — {{formatDay(r.last)}}</div>
      <DialogTitle as-child><h2 tabindex="-1" ref="heading">{{['Что получилось?', 'Что стоит изменить?', 'Как проверим решение?'][step]}}</h2></DialogTitle>
    </template>
    <template v-if="step===1" #intro>
      <div class="title">{{r.goal.title}}</div>
      <p>Выберите одно изменение. Так через неделю будет проще понять, что помогло.</p>
    </template>
    <div v-if="step!==1" class="title">{{r.goal.title}}</div>
    <template v-if="step===0">
      <div v-if="r.experiment" class="insight"><b>Что решили проверить</b>{{r.experiment}}</div>
      <div class="evidence">
        <div v-if="hasValue(r.before)">{{r.sum?'К началу недели':r.prior?'Прошлый замер':'На старте'}} · <b>{{quantity(r.before,r.unit)}}</b></div>
        <div v-for="row in r.rows" :key="row.task.id">
          {{row.task.title}}
          <b v-if="row.effort">{{progressText(row.effort)}}</b>
          <b v-else>{{progressText({actual:row.count,target:row.days,unit:'раз'})}}</b>
        </div>
      </div>
      <p v-if="r.ongoing">Неделя ещё идёт. В плане учтены все дни до воскресенья.</p>
      <p v-if="r.sum">Всего по цели · {{progressText({actual:check.actual,target:r.goal.target,unit:r.unit})}}</p>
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
      <OptionGroup class="options" label="Решение на неделю" :options="options" :model-value="draft.mode" @update:model-value="choose"/>
      <div v-if="keeping" class="evidence">
        <b>Расписание останется без изменений</b>
        <div v-for="task in r.available" :key="task.id">{{task.title}}<small>{{describeTask(task)}}</small></div>
        <p v-if="!r.available.length">Повторяющихся действий нет.</p>
      </div>
      <template v-else>
        <ChoiceField v-if="editing" label="Какое действие?" :model-value="draft.sourceId" :options="r.available"
          @update:model-value="draft.sourceId=$event;choose(draft.mode)"/>
        <TaskFields :key="draft.sourceId+draft.mode" v-model="draft.intention" :from="weekday(start)"
          :title-label="draft.mode==='edit'?undefined:'Новое действие'" :unit="linkedUnit?r.goal.unit:undefined"
          :require-effort="r.sum && editing && matchesUnit(source,r.goal)"/>
        <p>Изменения действуют с {{formatDay(start)}}. Старые отметки сохранятся.</p>
      </template>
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
        v-model="draft.nextExpected" :placeholder="hasValue(check.actual)?'Сейчас '+numberText(check.actual):'Ожидаемый результат'"/>
      <p>Через неделю в «Итогах» вы увидите своё решение и сможете его пересмотреть.</p>
    </template>
    <template #secondary>
      <button v-if="step" type="button" class="quiet" :disabled="saving" @click="go(step-1)"><ArrowLeft :size="16"/>Назад</button>
    </template>
    <template #actions>
      <button class="primary" :disabled="saving" :aria-label="step===2?'Сохранить решение':undefined">
        <template v-if="step===2">Сохранить<span class="detail"> решение</span></template>
        <template v-else>Далее<ArrowRight/></template>
      </button>
    </template>
  </PlanForm>
</template>

<style scoped>
.weekly :deep(.item-fields){container-type:inline-size}
.weekly :deep(footer .item-actions button){flex:1}
@media (max-width:735px), (any-pointer:coarse){
  .weekly .detail{display:none}
  .weekly .eyebrow{padding-right:0;font-size:var(--caption)}
}
.weekly h2{outline:none;padding-right:0}
.eyebrow{font-size:var(--label);color:var(--accent);padding-right:24px}
.title{font-size:var(--label);margin-top:-5px;color:var(--muted)}
.evidence,.insight{display:grid;gap:var(--gap-sm);border-radius:14px;padding:15px 16px;font-weight:500;line-height:1.55;background:var(--soft)}
.evidence b,.evidence small{display:block;font-size:var(--label);font-weight:700}
.insight{background:color-mix(in srgb,var(--accent) 8%,var(--paper));gap:var(--gap-xs)}
.feedback{min-height:calc(34px + 3lh);align-content:start}
@container(max-width:440px){.feedback{min-height:calc(34px + 4lh)}}
@container(max-width:340px){.feedback{min-height:calc(34px + 5lh)}}
@container(max-width:285px){.feedback{min-height:calc(34px + 6lh)}}
</style>
