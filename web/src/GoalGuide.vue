<script setup>
import ConfirmDialog from './ui/ConfirmDialog.vue'
import VersionConflict from './ui/VersionConflict.vue'
import { goalText } from './format'
import { describeTask } from './review'
import PlanForm from './ui/PlanForm.vue'
import NumberField from './ui/NumberField.vue'
import { ref, computed, nextTick, watch } from 'vue'
import { ArrowLeft, ArrowRight, Check, ChevronRight, Plus, X, Pencil, CalendarCheck, Target } from 'lucide-vue-next'
import { StepperRoot, StepperItem, StepperTrigger, ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import GoalName from './ui/GoalName.vue'
import MeasurementFields from './MeasurementFields.vue'
import { automatic, targetIssue, cadence, clash, duplicateMessage, matchesUnit, defaultCheck } from './measurement'
import TaskFields from './TaskFields.vue'
import { formatDay, icons } from './plan'
import { examples, newGuide, newIntention, firstDay, firstReview } from './guide'
import { useFieldVisibility } from './ui/fieldVisibility'

const props = defineProps({
  goals: Array, today: String, count: Number, saving: Boolean,
  initial: Object, store: Function, finish: Function
})
const emit = defineEmits(['leave'])
const steps = [
  ['Цель', 'Чего вы хотите достичь?', 'Выберите одну важную для вас цель. Опишите, что хотите изменить в своей жизни.'],
  ['Результат', 'Как измерим результат?', 'Выберите, откуда брать данные о продвижении к цели.'],
  ['Действия', 'Что будете делать?', 'Начните с одного посильного действия. Выберите время и дни, в которые будете его повторять.'],
  ['Мой план', 'Всё готово?', 'Проверьте цель, расписание и способ измерения. Любую часть плана можно изменить.']
]
const availableExamples = computed(()=>examples.filter(sample=>!props.goals.some(g=>g.title===sample.title)))
const clone = data => JSON.parse(JSON.stringify(data))
const fresh = sample => newGuide(props.today, props.count % icons.length, sample)
function restore(data) {
  const d = clone(data)
  if (d.version!==2) {
    d.version=2
    d.step=0
    d.goal.title ||= d.goal.vision?.slice(0,70) || ''
    Object.assign(d.goal,{mode:'manual',frequency:'week',firstCheck:defaultCheck(props.today,'week',d.goal.due)})
  }
  return d
}
const state = ref(props.initial ? restore(props.initial) : fresh())
const goal = computed(()=>state.value.goal)
const step = computed(()=>state.value.step)
const review = computed(()=>firstReview(props.today, goal.value.due, state.value.intentions))
const heading = ref(null)
const form = ref(null)
useFieldVisibility(()=>form.value?.$el)
const error = ref('')
const remoteDraft = ref(null)
let submitted = null
const longDate = day => formatDay(day, {day:'numeric', month:'long',year:'numeric'})

watch([state,()=>state.value.intentions.length], () => { error.value = '' })

// Refreshes may bring in a later step from another device while this form is open.
watch(() => props.initial, (current, previous) => {
  if (!current) return
  const incoming = JSON.stringify(current)
  if (incoming === submitted) {
    submitted = null
    return
  }
  if (incoming === JSON.stringify(previous) || incoming === JSON.stringify(state.value)) return
  if (JSON.stringify(state.value) === JSON.stringify(previous) || (!previous && !goal.value.title)) {
    state.value = restore(current)
  } else {
    remoteDraft.value = current
  }
})

function useRemote() {
  state.value = restore(remoteDraft.value)
  remoteDraft.value = null
}

async function leave(section) {
  if (props.saving) return
  if (!goal.value.title || remoteDraft.value || await props.store(clone(state.value))) emit('leave', section)
}
defineExpose({leave})

const replacing = ref(false)
const replacement = ref(null)
function choose(sample) {
  if (sample?.label === state.value.example) return
  if (!goal.value.title) state.value = fresh(sample)
  else {
    replacement.value = sample
    replacing.value = true
  }
}
function replaceDraft() {
  state.value = fresh(replacement.value)
  replacing.value = false
}
async function jump(to) {
  if (props.saving || remoteDraft.value) return
  const draft = clone(state.value)
  draft.step = to
  submitted = JSON.stringify(draft)
  if (!await props.store(draft)) {
    submitted = null
    return
  }
  state.value = draft
  await nextTick()
  heading.value?.focus({preventScroll:true})
  window.scrollTo(0,0)
}
function next(report) {
  if (props.saving || remoteDraft.value) return
  const {due} = goal.value
  const items = state.value.intentions
  if (step.value===0 && !goal.value.title) return report('Введите название цели.', 'input')
  if (step.value===1 && !goal.value.unit) return report('Заполните единицу измерения.', '.amounts .field-row input')
  if (step.value===1) {
    if (!due || due<props.today) {
      return report('Выберите срок цели, начиная с сегодняшнего дня.', '.due-date button')
    }
    const sum = automatic(goal.value)
    const {frequency,firstCheck}=goal.value
    if (!sum && frequency!=='event' && (!firstCheck || firstCheck<props.today || firstCheck>due)) {
      return report('Выберите первую проверку с сегодняшнего дня до срока цели включительно.', '.first-check button')
    }
    const issue = targetIssue(goal.value)
    if (issue) return report(issue, '[name=target]', ()=>targetIssue(goal.value))
    if (sum) {
      items[0].effort ||= {amount:'',unit:goal.value.unit}
      for (const t of items) if(t.effort && !matchesUnit(t,goal.value)) t.effort={amount:'',unit:goal.value.unit}
    }
    if (state.value.example && examples.find(e=>e.label===state.value.example)?.unit!==goal.value.unit)
      state.value.expected=''
  }
  if (step.value===2) {
    for (const [i, task] of items.entries()) {
      const row = form.value.$el.querySelectorAll('.intention')[i]
      if (!task.title) return report('Введите название действия № '+(i+1)+'.', row.querySelector('textarea'))
      const dayIssue = ()=>!task.days.length ? 'Выберите дни для действия № '+(i+1)+'.'
        : firstDay(task.days,props.today)>due ? 'Первое действие запланировано после срока цели. Измените дни или срок.' : ''
      if (dayIssue()) return report(dayIssue(),row.querySelector('.weekdays button'),dayIssue)
      const duplicate = ()=>items.slice(0,i).some(other=>clash({...task,start:props.today},{...other,start:props.today}))
        ? duplicateMessage : ''
      if (duplicate()) return report(duplicateMessage, row.querySelector('textarea'), duplicate)
    }
    if (automatic(goal.value) && !items.some(t=>matchesUnit(t,goal.value))) {
      return report('Добавьте хотя бы одно действие с количеством в единицах цели.', '.effort-fields [role=switch]')
    }
    if (!automatic(goal.value) && goal.value.frequency!=='event' && goal.value.firstCheck<review.value.first)
      goal.value.firstCheck=defaultCheck(review.value.first,goal.value.frequency,due)
  }
  if (step.value < steps.length-1) return jump(step.value+1)
  if (due < props.today) return jump(1)
  if (state.value.intentions.some(t=>firstDay(t.days,props.today)>due)) return jump(2)
  props.finish(clone(state.value))
}
</script>

<template>
  <section class="guide" aria-labelledby="guide-title">
    <div class="journey">
      <h2>{{count?'Новая цель':'Моя первая цель'}}</h2>
      <StepperRoot as="ol" aria-label="Шаги планирования" :model-value="step+1" :announce="false"
        @update:model-value="jump($event-1)">
        <StepperItem as="li" v-for="([name],i) in steps" :key="i" :step="i+1" :class="{reached:i<=step}" :disabled="i>=step || saving">
          <StepperTrigger :aria-label="name">
            <b><Check v-if="i<step" :size="16"/><template v-else>{{i+1}}</template></b>
            <span>{{name}}</span>
          </StepperTrigger>
        </StepperItem>
      </StepperRoot>
    </div>

    <PlanForm v-model:error="error" ref="form" class="question" :hint="steps[step][2]" @submit="next">
      <template #heading>
        <div class="step-top">
          <span>Шаг {{step+1}} из {{steps.length}} · {{steps[step][0]}}</span>
          <button type="button" class="text-action" :disabled="saving" @click="leave()">{{count?'К плану':'Позже'}}<X :size="16"/></button>
        </div>
        <VersionConflict v-if="remoteDraft" title="Черновик изменён на другом устройстве" :busy="saving"
          @resolve="$event ? remoteDraft=null : useRemote()"/>
        <h1 id="guide-title" ref="heading" tabindex="-1">{{steps[step][1]}}</h1>
      </template>

      <div v-if="step===0" class="questions">
        <GoalName v-model="state.goal" label="Моя цель"/>
        <ConfirmDialog v-model:open="replacing" title="Заменить черновик?"
          :action="replacement?'Заменить':'Очистить'" @confirm="replaceDraft">
          <p>{{replacement?'Цель и действия будут взяты из шаблона «'+replacement.label+'».':'Поля цели и действий будут очищены.'}}</p>
        </ConfirmDialog>
        <div v-if="availableExamples.length" class="samples">
          <div class="field-heading">
            <h3>Шаблоны целей</h3>
            <button type="button" class="text-action clear-example" :disabled="!state.example" aria-haspopup="dialog" @click="choose()">Убрать шаблон</button>
          </div>
          <ToggleGroupRoot type="single" orientation="vertical" aria-label="Шаблоны целей" :model-value="state.example ?? ''"
            @update:model-value="choose(availableExamples.find(sample=>sample.label===$event))">
            <ToggleGroupItem v-for="sample in availableExamples" :key="sample.label" :value="sample.label"
              :aria-haspopup="goal.title?'dialog':undefined" class="choice" :class="'color'+sample.icon">
              <span class="tile"><component :is="icons[sample.icon]"/></span>
              {{sample.label}}
              <Check v-if="state.example===sample.label" :size="18"/><ChevronRight v-else :size="18"/>
            </ToggleGroupItem>
          </ToggleGroupRoot>
        </div>
      </div>

      <div v-else-if="step===1" class="questions">
        <MeasurementFields v-model="state.goal" :today="today"/>
      </div>

      <div v-else-if="step===2" class="questions">
        <p class="context"><Target :size="18"/>{{goal.title}} · {{goalText(goal)}}</p>
        <div class="intention" v-for="(task,i) in state.intentions" :key="i">
          <TaskFields v-model="state.intentions[i]" :title-label="'Действие '+(i+1)"
            :unit="automatic(goal)?goal.unit:undefined" :require-effort="automatic(goal) && i===0 && !!task.effort">
            <template #action>
              <button type="button" class="text-action danger" v-if="state.intentions.length>1" @click="state.intentions.splice(i,1)">Удалить</button>
            </template>
          </TaskFields>
        </div>
        <button type="button" class="text-action more-task" @click="state.intentions.push(newIntention())"><Plus :size="18"/>Ещё одно действие</button>
      </div>

      <div v-else class="questions">
        <p class="context" v-if="automatic(goal)">Общий результат обновляется после каждой записи. Дополнительный замер не нужен.</p>
        <p class="context" v-else>{{cadence(goal)}}{{goal.frequency==='event'?'':' · Первая проверка '+longDate(goal.firstCheck)}}</p>
        <NumberField v-if="!automatic(goal) && goal.frequency!=='event'" :label="'Ориентир к '+formatDay(goal.firstCheck)+', '+goal.unit"
          :max="1000000000" v-model="state.expected" placeholder="Можно оставить пустым"><small>По желанию</small></NumberField>
        <div class="recap">
          <button type="button" @click="jump(1)">
            <Target/><span><strong>{{goal.title}}</strong>{{goalText(goal)}} к {{longDate(goal.due)}}</span><Pencil/>
          </button>
          <button type="button" v-for="(task,i) in state.intentions" :key="i" @click="jump(2)">
            <CalendarCheck/><span><strong>{{task.title}}</strong>{{describeTask(task)}}</span><Pencil/>
          </button>
        </div>
        <p class="note">Первое действие {{review.first===today?'сегодня':'— '+formatDay(review.first)}}. Если план кажется слишком плотным, сократите шаг или выберите меньше дней.</p>
      </div>
      <div class="guide-actions">
        <button class="quiet" type="button" v-if="step" :disabled="saving" @click="jump(step-1)"><ArrowLeft :size="17"/>Назад</button>
        <small v-else>Черновик сохранится при переходе дальше</small>
        <button :disabled="saving || !!remoteDraft" class="primary">{{step===3?'Сохранить план':'Далее'}} <ArrowRight/></button>
      </div>
    </PlanForm>
  </section>
</template>

<style scoped>
.guide {
  max-width: 1030px;
  margin: clamp(0px, 3vh, 35px) auto;
  display: grid;
  grid-template-columns: 35% minmax(0, 1fr);
  border-radius: var(--radius-panel);
  overflow: clip;
  border: 1px solid var(--line);
  background: var(--paper);
  box-shadow: 0 15px 50px #12203106;
}
.journey {
  padding: 48px 0 276px 13%;
  background: linear-gradient(var(--mist), transparent 32%) center bottom / 100% 350px no-repeat,
    var(--art) 70% bottom / auto 350px no-repeat var(--mist);
}
.journey h2 { font-size: 22px; letter-spacing: -.8px }
ol { list-style:none; margin:30px 0 0; padding:0 }
li { position:relative; padding-bottom:18px }
li:last-of-type { padding:0 }
li:not(:last-of-type)::after {
  content:''; width:1px; background:currentColor; opacity:.2;
  position:absolute; top:36px; bottom:2px; left:17px
}
li button { width:100%; justify-content:flex-start; gap:15px; font-size:var(--input) }
li button:disabled { opacity:.64 }
li b { display:grid;place-items:center; width:34px;height:34px; border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:50%;font-size:var(--label) }
.reached button:disabled,.reached button { opacity:1; font-weight:750 }
.reached b { color:var(--accent);border-color:var(--accent) }
[aria-current] b { color:var(--accent); background:var(--tint); box-shadow:inset 0 0 0 1px currentColor }
.question { display:flex; flex-direction:column; padding:45px 9% 42px; min-width:0 }
.step-top, .guide-actions { display:flex; align-items:center; justify-content:space-between; gap:var(--gap-md) }
.step-top { font-size:var(--caption);font-weight:750;color:var(--accent) }
.step-top button,.guide-actions small,.clear-example { font-size:var(--caption); color:var(--muted) }
.step-top button:hover,.clear-example:hover {color:var(--accent)}
h1 { margin:22px 0 12px; font-size:clamp(32px,3vw,40px); letter-spacing:-.043em; line-height:1.08;outline:none;text-wrap:balance }
.note { color:color-mix(in srgb,var(--ink) 28%,var(--muted));line-height:1.58 }
.question :deep(.form-guidance){margin-bottom:var(--space)}
.note { font-size:var(--label) }
.questions,.intention {display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space)}
h3 { display:block; font-size:var(--label); font-weight:700 }
.questions small { color:var(--muted); font-weight:500; margin-left:8px }
.samples,.samples [role=group] { display:grid;gap:var(--gap-sm) }
.clear-example:disabled{visibility:hidden}
.samples h3 { margin-bottom:3px }
.samples button:not(.clear-example) { font-size:var(--label); justify-content:flex-start; gap:var(--gap-md); padding:10px var(--gap-lg) 10px var(--gap-md) }
.samples .tile { height:34px; width:34px; border-radius:10px }
.samples .tile svg { width:19px;height:19px }
.samples button>svg {margin-left:auto;color:var(--muted)}
.samples [aria-pressed=true]>svg { color:var(--accent) }
.guide-actions { margin-top:auto;padding-top:30px }
.guide-actions .primary {min-width:132px}
.context, .recap { background:var(--bg); border-radius:var(--radius); font-size:var(--label); overflow-wrap:anywhere }
.context { display:flex;align-items:center;gap:var(--gap-md);padding:13px 15px }
.context svg {color:var(--accent)}
.intention+.intention {border-top:1px solid var(--line);padding-top:var(--space)}
.more-task {justify-self:start}
.recap {padding:0 18px}
.recap button {display:flex;align-items:center;justify-content:flex-start;gap:14px;width:100%;padding:16px 0;text-align:left}
.recap button+button {border-top:1px solid var(--line)}
.recap button>span {flex:1;font-size:var(--caption);font-weight:550;color:var(--muted)}
.recap strong {display:block;font-size:var(--body);color:var(--ink);margin-bottom:4px}
.recap button>svg:first-child {color:var(--accent);width:20px}
.recap button>svg:last-child {width:15px}
@media (max-width:980px) {
  .guide {margin-top:0;grid-template-columns:32% minmax(0,1fr)}
  .journey {padding-left:10%;background-position:center bottom,63% bottom}
  .journey h2 {font-size:21px}
  .question {padding:36px 7%}
  li button {font-size:var(--body);gap:9px}
}
@media (max-width:735px) {
  .guide {display:block}
  .journey {padding:18px 22px; background:linear-gradient(90deg,var(--mist),transparent 60%),var(--art) 53% 54% / cover}
  .journey h2 {font-size:var(--subtitle)}
  ol {display:flex;gap:9px;margin-top:12px}
  li {padding:0}
  li button {display:block}
  li button:disabled {opacity:1}
  li b {width:26px;height:26px;background:var(--mist);font-size:var(--caption)}
  li span,li:not(:last-of-type)::after {display:none}
  .question {padding:21px}
  h1 {font-size:32px;margin:17px 0 10px}
  .samples button:not(.clear-example){padding:8px 10px}
  .guide-actions {padding-top:22px}
  .guide-actions .primary {min-width:108px}
}
@media (max-width:480px) {
  .journey {background-size:cover,auto 138px;background-position:center,39% 57%}
  .question {padding:18px}
}
@media (max-width:370px) {
  .journey {padding-inline:15px}
  .question {padding:15px}
  h1 {font-size:29px}
  .step-top button {gap:3px}
  .guide-actions .primary {min-width:96px}
  .samples button:not(.clear-example) {gap:var(--gap-sm);font-size:var(--caption)}
}
</style>
