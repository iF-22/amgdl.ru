<script setup>
import { ref, watch, watchEffect, onUnmounted, provide } from 'vue'
import { ConfigProvider } from 'reka-ui'
import { Check, Moon, Sun, RotateCcw, Pencil, Trash2, BookOpen, CalendarDays } from 'lucide-vue-next'
import { dateKey, addDays, icons, formatDay, mondayOf, weekday } from './plan'
import { targetIssue } from './measurement'
import { goalText } from './format'
import DayAmount from './DayAmount.vue'
import EffortLog from './EffortLog.vue'
import { describeTask } from './review'
import ConfirmDialog from './ui/ConfirmDialog.vue'
import VersionConflict from './ui/VersionConflict.vue'
import TaskFields from './TaskFields.vue'
import FrequencyField from './FrequencyField.vue'
import { intervals } from './notifications'
import MeasurementFields from './MeasurementFields.vue'
import GoalName from './ui/GoalName.vue'
import NightScene from './ui/NightScene.vue'
import TextField from './ui/TextField.vue'
import NumberField from './ui/NumberField.vue'
import OptionGroup from './ui/OptionGroup.vue'
import SwitchField from './ui/SwitchField.vue'
import ChoiceField from './ui/ChoiceField.vue'
import DayPicker from './ui/DayPicker.vue'
import DatePicker from './ui/DatePicker.vue'
import WeekCalendar from './ui/WeekCalendar.vue'
import TimeField from './ui/TimeField.vue'
import Modal from './ui/Modal.vue'
import PlanForm from './ui/PlanForm.vue'
import WeeklyNotes from './WeeklyNotes.vue'
import { rekaConfig } from './ui/rekaConfig'

const dark = ref(matchMedia('(prefers-color-scheme: dark)').matches)
const palette = [
  ['action','Действие'],['tint','Выбор'],['progress','Прогресс'],['danger','Ошибка'],
  ['ink','Текст'],['muted','Подпись'],['line','Разделитель'],['paper','Карточка']
]
const type = [['title','Заголовок'],['input','Ввод'],['body','Текст'],['label','Метка'],['caption','Подпись']]
const sizes = [['control-height','Поля и кнопки'],['icon-size','Кнопка со значком'],['space','Между полями'],['radius','Скругление поля'],['radius-panel','Скругление карточки']]
const tokens = ref({})
function readTokens() {
  const styles = getComputedStyle(document.documentElement)
  tokens.value = Object.fromEntries([...palette,...type,...sizes].map(([key])=>[key,styles.getPropertyValue('--'+key).trim()]))
}
watchEffect(()=>{
  document.documentElement.dataset.theme = dark.value?'dark':'light'
  readTokens()
})
const small = matchMedia('(max-width:735px)')
small.addEventListener('change',readTokens)
onUnmounted(()=>small.removeEventListener('change',readTokens))

const today = dateKey(new Date())
const calendarDay = ref(today)
const calendarMonday = ref(mondayOf(today))
function exampleCompletion(key) {
  const progress = key>today ? 0 : key===today ? 60 : [100,40,100,80,100,60,0][weekday(key)]
  return {total:1, done:Number(progress===100), partial:Number(progress>0 && progress<100), progress}
}
const example = {title:'Прочитать книгу',icon:2,mode:'sum',baseline:0,target:300,unit:'страниц',
  due:addDays(today,30),frequency:'week',firstCheck:addDays(today,7)}
const saved = ref({...example})
const draft = ref({...example})
const editor = ref(false)
const confirm = ref(false)
const status = ref('')
const error = ref('')
watch(editor,open=>{
  error.value=''
  if (open) draft.value = {...saved.value}
})
function save(report) {
  const issue = targetIssue(draft.value)
  if (issue) return report(issue,'[name=target]',()=>targetIssue(draft.value))
  saved.value = {...draft.value}
  editor.value = false
  status.value = 'Изменения сохранены в примере.'
}
function reset() {
  saved.value = {...example}
  status.value = 'Исходная цель восстановлена.'
}
const variants = [{id:'book',title:'Чтение',icon:BookOpen},{id:'review',title:'Разбор',icon:CalendarDays}]
const mode = ref('book')
const remind = ref(true)
const days = ref([0,2,4])
const minutes = ref(15)
provide('notificationAccount',ref({enabled:true,settings:{actions:true,minutes}}))
const taskOpen = ref(false)
const taskGoals = [
  {id:'book',title:'Прочитать книгу'},
  {id:'language',title:'Читать на английском без словаря'},
  {id:'rest',title:'Проводить вечер без телефона'}
]
const task = ref({title:'Читать перед сном',goal:'book',start:today,time:'19:30',days:[0,1,2,3,4],effort:{amount:10,unit:'страниц'}})
const taskDraft = ref()
const logOpen = ref(false)
const actual = ref(2.5)
const logDraft = ref()
function saveTask() {
  if (task.value.effort?.unit!==taskDraft.value.effort?.unit) actual.value=0
  task.value=taskDraft.value
  taskOpen.value=false
}
function editLog() {
  const {title,effort} = task.value
  logDraft.value={title,key:today,actual:actual.value,target:effort.amount,unit:effort.unit}
}
const conflict = ref('initial')
function editTask() {
  taskDraft.value = JSON.parse(JSON.stringify(task.value))
}
const name = ref('')
const amount = ref(10)
const frequency = ref('week')
const date = ref(today)
const time = ref('19:30')
const note = ref('')
const valid = ref(false)
watch([name,amount,minutes,date,time,note],()=>{valid.value=false})
const notesOpen = ref(false)
const notes = ref({result:'',adjust:''})
const notesDraft = ref()
const savedNotes = ref(false)
function saveNotes() {
  notes.value = notesDraft.value
  notesOpen.value = false
  savedNotes.value = true
}
</script>

<template>
  <ConfigProvider v-bind="rekaConfig">
    <main class="shell showcase">
      <header class="masthead">
        <img src="/mark.svg" alt="" width="32" height="32">
        <nav aria-label="Разделы дизайн-системы">
          <a href="#base">Основы</a><a href="#components">Компоненты</a><a href="#calendar">Календарь</a><a href="#forms">Формы</a>
        </nav>
        <button class="subtle compact-action" @click="dark=!dark">
          <component :is="dark?Sun:Moon"/>{{dark?'Светлая тема':'Тёмная тема'}}
        </button>
      </header>
      <section class="hero">
        <NightScene/>
        <h1>Дизайн-система</h1>
        <p>Проверьте, как работают кнопки, поля и окна. Примеры не меняют ваш план.</p>
      </section>

      <div id="base" class="pair">
        <section class="panel">
          <h2>Палитра</h2>
          <div class="swatches">
            <div v-for="[key,label] in palette" :key="key">
              <div :style="{background:'var(--'+key+')'}"></div>
              <b>{{label}}</b><code>{{tokens[key]}}</code>
            </div>
          </div>
        </section>
        <section class="panel">
          <h2>Типографика</h2>
          <div class="specimen">
            <div v-for="[key,label] in type" :key="key">
              <span :style="{fontSize:'var(--'+key+')'}">{{label}}</span>
              <code>Manrope · {{tokens[key]}}</code>
            </div>
          </div>
        </section>
      </div>

      <div id="components" class="pair">
        <section class="panel">
          <h2>Действия и окна</h2>
          <p class="hint">Одна яркая кнопка для главного действия. Удаление подтверждаем в отдельном окне.</p>
          <p class="hint">На телефоне откройте «Изменить цель», затем нажмите на значок цели. Редактор займёт экран, а выбор значка откроется снизу.</p>
          <div v-if="saved" class="sample">
            <div class="sample-title">
              <component :is="icons[saved.icon]" :size="20"/>
              <div>
                <b>{{saved.title}}</b>
                <p class="hint">{{goalText({...saved,value:saved.baseline})}} · до {{formatDay(saved.due)}}</p>
              </div>
            </div>
            <div class="buttons">
              <Modal v-model:open="editor" size="editor" art>
                <template #trigger>
                  <button class="primary"><Pencil/>Изменить цель</button>
                </template>
                <PlanForm v-model:error="error" class="item-form" @submit="save" editor-title="Изменить цель">
                  <GoalName label="Название цели" v-model="draft"/>
                  <MeasurementFields v-model="draft" :today="today" editing :current="draft.baseline"/>
                  <template #secondary>
                    <button class="quiet" type="button" @click="editor=false">Отмена</button>
                  </template>
                  <template #actions>
                    <button class="primary"><Check/>Сохранить</button>
                  </template>
                </PlanForm>
              </Modal>
              <button class="subtle" @click="reset"><RotateCcw/>Сбросить</button>
              <ConfirmDialog v-model:open="confirm" title="Удалить цель из примера?" action="Удалить"
                @confirm="confirm=false;saved=null;status='Цель удалена из примера.'">
                <template #trigger>
                  <button class="icon danger" aria-label="Удалить цель" title="Удалить цель"><Trash2/></button>
                </template>
                <p>Цель исчезнет только из этого примера. Её можно будет восстановить.</p>
              </ConfirmDialog>
            </div>
          </div>
          <button v-else class="subtle" @click="reset"><RotateCcw/>Восстановить пример</button>
          <p class="hint" role="status">{{status || 'Откройте редактор, измените цель и сохраните её. Кнопка «Сбросить» вернёт исходные значения.'}}</p>
        </section>
        <section class="panel">
          <h2>Выбор</h2>
          <p class="hint">Выберите один вариант, включите напоминания или отметьте несколько дней.</p>
          <OptionGroup v-model="mode" label="Занятие" :options="variants"/>
          <SwitchField v-model="remind">Напоминать о занятии</SwitchField>
          <DayPicker v-model="days" allow-once/>
          <FrequencyField v-model="frequency"/>
        </section>
      </div>

      <section id="calendar" class="pair calendar-example">
        <div>
          <h2>Календарь</h2>
          <p class="hint">Стрелки и свайпы листают недели. Выбранный день меняется только при выборе даты. Нажмите на диапазон, чтобы открыть месяц.</p>
          <p role="status">Выбрано · {{formatDay(calendarDay,{day:'numeric',month:'long',year:'numeric'})}}</p>
        </div>
        <WeekCalendar v-model="calendarDay" v-model:monday="calendarMonday" :today="today" :completion="exampleCompletion"/>
      </section>

      <section id="forms" class="panel">
        <h2>Поля и проверка</h2>
        <PlanForm class="demo-form" hint="Оставьте название пустым и нажмите «Проверить». Фокус вернётся в поле с ошибкой." @input="valid=false" @submit="valid=true">
          <TextField v-model="name" label="Название" placeholder="Например, прочитать главу" pattern=".*\S.*" required/>
          <div class="two">
            <NumberField v-model="amount" label="Страниц в день" :min="1" :max="1000" required/>
            <TextField label="Единица" model-value="страниц" disabled/>
          </div>
          <ChoiceField label="Когда напоминать" :options="intervals" v-model="minutes"/>
          <div class="schedule-fields">
            <DatePicker label="Дата начала" v-model="date"/>
            <TimeField v-model="time"/>
          </div>
          <TextField label="Заметка" v-model="note" multiline placeholder="Что помогло сегодня?"/>
          <div class="buttons">
            <button class="primary"><Check/>Проверить</button>
            <span v-if="valid" role="status">Поля заполнены верно</span>
          </div>
        </PlanForm>
      </section>
      <section id="mobile-input" class="panel">
        <h2>Окна и мобильный ввод</h2>
        <p>На телефоне выбор цели, даты и времени открывается сверху, как и другие рабочие окна. Только «Ещё» остаётся рядом с нижней навигацией. На компьютере список раскрывается у поля.</p>
        <p>Если хотя бы на одном шаге возможен ввод, оставляем нижний край экрана свободным с самого открытия. При показе и скрытии клавиатуры верх окна, заголовок и кнопка сохранения остаются на месте.</p>
        <p class="hint">При повороте экрана в «Заметках недели» сохраняются выделение и видимая строка с курсором. В «Плане на день» цифра вставляется там, где стоял курсор до поворота.</p>
        <div class="buttons">
          <Modal v-model:open="notesOpen">
            <template #trigger>
              <button class="subtle" @click="notesDraft={...notes};savedNotes=false"><Pencil/>Открыть заметки</button>
            </template>
            <WeeklyNotes v-model="notesDraft" @save="saveNotes"/>
          </Modal>
          <a class="quiet" href="#sample-task">К редактору действия</a>
          <span v-if="savedNotes" role="status">Заметки сохранены в примере.</span>
        </div>
      </section>
      <div class="pair">
        <section id="sample-task" class="panel">
          <h2>Действие и расписание</h2>
          <p class="hint">После названия идут цель, количество, время, напоминание и дни. Если расписание остаётся прежним, достаточно сводки.</p>
          <div class="sample">
            <strong>{{task.title}}</strong>
            <p class="hint">{{describeTask(task)}}</p>
            <Modal v-model:open="taskOpen" art>
              <template #trigger>
                <button class="subtle" @click="editTask"><Pencil/>Изменить действие</button>
              </template>
              <PlanForm class="item-form task-editor" @submit="saveTask" editor-title="Изменить действие">
                <TaskFields v-model="taskDraft" title-label="Что я сделаю?" initial-focus allow-once>
                  <template #context>
                    <ChoiceField label="Для какой цели?" :options="taskGoals" v-model="taskDraft.goal"/>
                  </template>
                  <template #start><DatePicker v-model="taskDraft.start" label="Дата начала"/></template>
                </TaskFields>
                <template #secondary>
                  <button type="button" class="quiet" @click="taskOpen=false">Отмена</button>
                </template>
                <template #actions>
                  <button class="primary"><Check/>Сохранить</button>
                </template>
              </PlanForm>
            </Modal>
          </div>
          <template v-if="task.effort">
            <p class="hint">«За день» заменяет прежний итог. В поле и в списке используем запятую.</p>
            <Modal v-model:open="logOpen">
              <template #trigger>
                <DayAmount :title="task.title" :effort="{actual,target:task.effort.amount,unit:task.effort.unit}" @click="editLog"/>
              </template>
              <EffortLog v-model="logDraft" @save="actual=logDraft.actual;logOpen=false"/>
            </Modal>
          </template>
        </section>
        <section class="panel">
          <h2>Конфликт версий</h2>
          <p class="hint">Обе версии равноправны. До выбора объясняем, что произойдёт с другой.</p>
          <button v-if="conflict==='initial'" class="subtle" @click="conflict=null">Показать выбор версии</button>
          <VersionConflict v-else-if="conflict===null" title="План изменён на другом устройстве" @resolve="conflict=$event"/>
          <template v-else>
            <p role="status">{{conflict?'Выбрана версия из этой вкладки.':'Выбрана версия с другого устройства.'}}</p>
            <button type="button" class="subtle" @click="conflict=null">Повторить выбор</button>
          </template>
        </section>
      </div>
      <section class="panel">
        <h2>Размеры</h2>
        <div class="dimensions">
          <div v-for="[key,label] in sizes" :key="key">
            <b>{{label}}</b>
            <code>{{tokens[key]}}</code>
          </div>
        </div>
      </section>
    </main>
  </ConfigProvider>
</template>

<style scoped>
.showcase{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap-2xl);padding-block:var(--gap-xl) 64px}
.masthead,nav,.buttons,.sample-title,.specimen>div{display:flex;align-items:center;gap:var(--gap-md)}
.masthead,.specimen>div{justify-content:space-between}
nav{gap:var(--gap-2xl);font-size:var(--label)}
.hero{height:225px}
.hero h1{font-size:clamp(36px,4.7vw,56px);margin:0 0 14px}
.hero p{max-width:min(42%,350px);font-weight:600}
.pair,.demo-form,.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap-2xl)}
[id]{scroll-margin-top:var(--gap-lg)}
.calendar-example{align-items:center}
.calendar-example p{margin-top:var(--gap-sm)}
.panel:not(.calendar),.sample,.specimen{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:var(--gap-lg)}
.panel h2+.hint{margin-top:-8px}
.swatches{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--gap-lg) var(--gap-md);font-size:var(--caption)}
.swatches div>div{height:46px;border-radius:var(--radius);box-shadow:inset 0 0 0 1px #80808028;margin-bottom:6px}
.dimensions{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:var(--gap-lg);font-size:var(--label)}
code{display:block;color:var(--muted);font:500 13px/1.5 ui-monospace,monospace}
.specimen{gap:0}
.specimen>div{min-height:44px}
.specimen>div+div{border-top:1px solid var(--line)}
.specimen>div:first-child,.specimen>div:nth-child(4){font-weight:750}
.sample{padding:var(--gap-lg);border:1px solid var(--line);border-radius:var(--radius-lg)}
.sample-title{font-size:var(--subtitle);overflow-wrap:anywhere}
.sample-title svg{color:var(--accent)}
.sample-title p{margin-top:4px}
.buttons{gap:var(--gap-sm);flex-wrap:wrap}
.demo-form :deep(.form-guidance){grid-column:1/-1}
.demo-form{gap:var(--gap-lg) var(--gap-2xl);align-items:end}
.two{gap:var(--gap-md);align-items:end}
@media(max-width:900px){
  .pair,.demo-form{grid-template-columns:minmax(0,1fr)}
  .showcase,.pair{gap:var(--gap-lg)}
}
@media(max-width:735px){
  .masthead{flex-wrap:wrap}
  nav{order:3;flex:1 0 100%;justify-content:space-between;gap:4px}
  nav a{min-height:32px}
  .hero{height:175px}
  .hero h1{max-width:55%;font-size:clamp(30px,8vw,40px)}
  .hero p{font-size:var(--caption);max-width:68%}
  .hero::after{background:linear-gradient(90deg,var(--mist),color-mix(in srgb,var(--mist) 70%,transparent) 48%,transparent 84%)}
  .swatches{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:380px){
  .swatches{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sample{padding:10px}
  .masthead button{font-size:13px;padding:7px}
  .masthead button svg{display:none}
}
</style>
