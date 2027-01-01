<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { Bell, Plus, ChevronLeft, ChevronRight, X, Pencil, Trash2, BookOpen, Repeat2, CloudOff, Smartphone, ChevronDown, Share, SquarePlus } from 'lucide-vue-next'
import { dateKey, parseDay, addDays, formatDay, weekdays, dayCompletion, occurs, icons, goalProgress, effortOn, isDone, recordEffort } from './plan'
import MeasurementFields from './MeasurementFields.vue'
import { automatic, resultAt, cadence, nextCheck, defaultCheck, clash, duplicateMessage, matchesUnit, contributes } from './measurement'
import EffortFields from './EffortFields.vue'
import GoalGuide from './GoalGuide.vue'
import { appendGuide, firstReview } from './guide'
import DayList from './DayList.vue'
import AccessPanel from './AccessPanel.vue'
import PlanNav from './PlanNav.vue'
import { sections, readSection, rememberSection } from './navigation'
import WeeklyReview from './WeeklyReview.vue'
import { weeklyGoal, applyReview, initialCheck, saveMeasurement, mondayOf } from './review'
import GoalChecks from './GoalChecks.vue'
import { usePlan } from './usePlan'
import { canPush, setPush } from './api'

const props = defineProps({ initialPage: String, entry:String })
const page = ref(props.initialPage)
const today = ref(dateKey(new Date()))
const selected = ref(today.value)
const monday = ref(mondayOf(today.value))
const currentWeek = computed(()=>monday.value===mondayOf(today.value))
const isDay = computed(()=>page.value==='day')
const guiding = computed(()=>page.value==='start')
const dialog = ref(''), modal = ref(null), toast = ref(''), error = ref('')
let timeout
function notify(text) {
  clearTimeout(timeout)
  toast.value = text
  timeout = setTimeout(()=>toast.value='',5000)
}
const newId = ()=>crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const {plan,account,change,refresh,pending,saving,offline,demo,enterDemo,exitDemo,unsent,conflict,resolve} = usePlan(dialog,notify,newId)
const busy = ref(false)
const locked = ref(false)
function show(name) {
  error.value = ''
  dialog.value = name
  nextTick(() => {
    if (name && !modal.value.open) modal.value.showModal()
    if (name) modal.value.querySelector('[autofocus]')?.focus()
  })
}
function close() {
  if (busy.value || locked.value || saving.value) return
  if (dialog.value==='access' && guiding.value && !account.value) go('day')
  dialog.value=''
}
watch(dialog, value => {
  if (value!=='access') locked.value=false
  if (!value) modal.value.close()
})
function selectDay(day) {
  selected.value = day
  monday.value = mondayOf(day)
}
async function pickCalendarDay(day, button) {
  if (!isDay.value) return go('day', day)
  // On mobile both task lists sit above the calendar and can change height.
  const top = button.getBoundingClientRect().top
  selectDay(day)
  await nextTick()
  const shift = button.getBoundingClientRect().top - top
  if (shift) window.scrollBy(0, shift)
}
function shiftWeek(offset) {
  monday.value = addDays(monday.value,offset*7)
}
function movePeriod(offset) {
  if (isDay.value) selectDay(addDays(selected.value,offset))
  else shiftWeek(offset)
}
function openPage(section, day = selected.value) {
  page.value = section
  if (isDay.value) selectDay(day)
  rememberSection(section)
  window.scrollTo(0,0)
}
function go(section, day = today.value) {
  if (section==='start') exitDemo()
  if (page.value !== section) {
    if (guiding.value) history.replaceState(null, '', '#'+section)
    else history.pushState(section === 'start' ? { fromPlan: true } : null, '', '#'+section)
  }
  openPage(section, day)
}
const guide = ref(null)
function selectSection(section) {
  if (guide.value) guide.value.leave(section)
  else go(section)
}
function leaveGuide(section) {
  if (section==='demo') switchDemo()
  else if (section) go(section)
  else if (history.state?.fromPlan) history.back()
  else go('day')
}
rememberSection(page.value)
window.addEventListener('hashchange', () => {
  if (/^#(pair=|demo$|login$)/.test(location.hash)) {
    location.reload()
    return
  }
  const section = readSection()
  if (section==='start') exitDemo()
  if (section !== 'help') openPage(section)
})
window.addEventListener('pageshow', event => {
  if (event.persisted) rememberSection(page.value)
})
function updateDay() {
  const now = dateKey(new Date())
  if (now===today.value) return
  if (selected.value===today.value) {
    if (currentWeek.value) monday.value = mondayOf(now)
    selected.value = now
  }
  today.value = now
}
setInterval(updateDay,30000)
document.addEventListener('visibilitychange',updateDay)
navigator.serviceWorker?.addEventListener('message',e=>{ if (e.data==='today') { exitDemo(); go('day') } })

const title = computed(()=> {
  if (!isDay.value) return sections[page.value]
  const relative = ['Вчера','Сегодня','Завтра'].find((_,i)=>addDays(today.value,i-1)===selected.value)
  return relative || formatDay(selected.value)
})
const dateLabel = computed(()=> {
  const label = formatDay(selected.value, {weekday:'long',day:'numeric',month:'long', ...(selected.value.slice(0,4)!==today.value.slice(0,4) ? {year:'numeric'} : {})})
  return label[0].toUpperCase()+label.slice(1)
})
const goals = computed(()=>plan.value.goals.map(g=>automatic(g) ? {...g,value:resultAt(plan.value,g,today.value)} : g))
const dueDate = g => nextCheck(plan.value,g,today.value)
const activeTasks = g => plan.value.tasks.filter(t=>t.goal===g.id && (!t.until||t.until>=today.value))
const plannedTasks = g => activeTasks(g).filter(t=>t.start>today.value)
const currentTasks = g => activeTasks(g).filter(t=>t.start<=today.value && (t.days.length || t.start===today.value))
const goalMap = computed(()=>new Map(goals.value.map(g=>[g.id,g])))
const tasksFor = key => plan.value.tasks.filter(t=>occurs(t,key)).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))
const tasks = computed(()=>tasksFor(selected.value))
const complete = t => isDone(t,selected.value)
const remaining = computed(()=>tasks.value.filter(t=>!complete(t)))
const finished = computed(()=>tasks.value.filter(complete))
const dayStatus = computed(()=>dayCompletion(tasks.value,selected.value))
const week = computed(()=> weekdays.map((name,i)=>{
  const key = addDays(monday.value,i)
  const {total, done, partial, progress} = key===selected.value ? dayStatus.value : dayCompletion(tasksFor(key),key)
  const summary = total
    ? progress+'% плана · Сделано '+done+' из '+total+(partial?' · В процессе '+partial:'')
    : 'Нет запланированных действий'
  const label = (key===today.value?'Сегодня, ':'')+formatDay(key)+' · '+summary
  return {name,key,day:parseDay(key).getDate(),progress,label}
}))
const reports = computed(()=>goals.value
  .map(g=>weeklyGoal(plan.value,g,monday.value,today.value))
  .filter(r=>r.rows.length || plan.value.reviews[monday.value]?.checks?.[r.goal.id] || monday.value>=mondayOf(today.value)))
const unreviewed = computed(()=>{
  if (!currentWeek.value) return false
  const last = addDays(monday.value,-7)
  return goals.value.some(goal=>{
    const report = weeklyGoal(plan.value,goal,last,today.value)
    return report.canPlan && !report.check.decision && report.rows.length
  })
})
const reviewed = ref(null)
function openReview(report) {
  reviewed.value=report
  show('weekly')
}
async function commitReview(decision) {
  const {goal,monday:start} = reviewed.value
  if (await change(p=>applyReview(p,goal.id,start,today.value,decision,newId))) {
    close()
    if (!unsent.value) notify('Решение сохранено. Расписание обновлено.')
  }
}
function logEffort(task) {
  const key = selected.value
  draft.value = {id: task.id, title:task.title, key, ...effortOn(task,key)}
  show('log')
}
async function saveEffort() {
  const {id,key,actual} = draft.value
  if (await change(p=>recordEffort(p.tasks.find(t=>t.id===id),key,actual))) close()
}
function toggle(t) {
  const key = selected.value
  change(p=>{
    const task = p.tasks.find(item=>item.id===t.id)
    if (effortOn(task,key)) return
    if (task.done.includes(key)) task.done = task.done.filter(d=>d!==key)
    else task.done.push(key)
  })
}
const draft = ref({})
const copy = v=>JSON.parse(JSON.stringify(v))
const owner = computed(()=>demo.value ? 'demo' : account.value?.id)
const created = ref(null)
watch(owner, () => {
  created.value = null
  if (dialog.value!=='access' && dialog.value!=='push') dialog.value=''
})
function storeStep(guide) {
  return change(p => { p.guide = guide })
}
async function finishGuide(guide) {
  const day = today.value
  if (await change(p=>{
    appendGuide(p,guide,day,newId)
    delete p.guide
  })) {
    const g=guide.goal
    created.value = {...firstReview(day,g.due,guide.intentions), message:automatic(g)
      ? 'Результат обновится после каждой записи.' : g.frequency==='event'
        ? 'Обновляйте результат в «Моих целях» по событию.' : 'Первый замер — '+formatDay(g.firstCheck)+'.'}
    go('day')
  }
}
function editGoal(goal) {
  if (!goal) return go('start')
  draft.value = {mode:'manual',frequency:'week',firstCheck:defaultCheck(today.value,'week',goal.due),...copy(goal)}
  draft.value.baseline ??= 0
  show('goal')
}
const taskGoal = computed(()=>goalMap.value.get(draft.value.goal))
const measured = id=>Object.values(plan.value.reviews).some(r=>typeof r.checks?.[id]?.actual==='number')
const sumUnit = computed(()=>{
  const g=taskGoal.value
  return g && automatic(g) && (!draft.value.effort || matchesUnit(draft.value,g)) ? g.unit : undefined
})
function syncActionUnit() {
  const g=taskGoal.value
  if (g && automatic(g) && !matchesUnit(draft.value,g)) draft.value.effort={amount:'',unit:g.unit}
}
function editTask(task, goalId) {
  if (!goals.value.length) return editGoal()
  draft.value = task ? copy(task) : {title:'',goal:goalId||goals.value[0].id,time:'',start:selected.value,days:[0,1,2,3,4,5,6],done:[]}
  if (!task) syncActionUnit()
  show('task')
}
async function saveItem() {
  const item = copy(draft.value)
  const isGoal = dialog.value==='goal'
  if (!item.title.trim() || (isGoal && !item.unit.trim())) { error.value='Заполните все обязательные поля.'; return }
  if (isGoal) {
    const old = goalMap.value.get(item.id)
    if (automatic(item) && item.target<=item.baseline) {
      error.value='Для суммы действий цель должна быть больше исходного значения.'
      return
    }
    if (automatic(item)) item.value=item.baseline
    else if (automatic(old)) item.value=old.value
    else if (!measured(item.id) && item.baseline!==(old.baseline ?? 0)) item.value=item.baseline
  } else {
    if (plan.value.tasks.some(t=>t.id!==item.id && clash(item,t))) {
      error.value=duplicateMessage
      return
    }
  }
  const created = !item.id
  if (created) item.id = newId()
  if (await change(p=>{
    const list = isGoal ? p.goals : p.tasks
    if (created) list.push(item)
    else list.splice(list.findIndex(i=>i.id===item.id),1,item)
  })) {
    close()
  }
}
async function remove() {
  const {id} = draft.value
  if (await change(p=>{
    p.tasks = p.tasks.filter(t=>t.id!==id && t.goal!==id)
    p.goals = p.goals.filter(g=>g.id!==id)
    for (const report of Object.values(p.reviews)) delete report.checks?.[id]
  })) {
    close()
    if (demo.value && !goals.value.length) toggleDemo()
  }
}
function measureNow(goal) {
  const report=weeklyGoal(plan.value,goal,mondayOf(today.value),today.value)
  checkGoal(report,true)
}
function checkGoal(report,quick=false) {
  if (report.sum) return
  draft.value = {goal:report.goal.id, ...initialCheck(report), week:report.monday}
  if (report.monday===mondayOf(today.value)) draft.value.date=today.value
  else draft.value.date ||= report.last
  show(quick?'measure':'check')
}
async function saveCheck() {
  const {goal,week,...check} = copy(draft.value)
  if (await change(p=>saveMeasurement(p,goal,week,check,today.value))) close()
}
function review() {
  draft.value = copy(plan.value.reviews[monday.value] || {result:'',adjust:''})
  show('review')
}
async function saveReview() {
  if (await change(p=>p.reviews[monday.value]=copy(draft.value))) close()
}
const reminder = ref('09:00')
const localZone = ref('')
const access = ref('')
const ticket = props.entry.startsWith('pair=') ? props.entry.slice(5) : ''
const secureContext = window.isSecureContext
let afterLogin = ''
function login(next='',initial='login') {
  if (saving.value) return
  afterLogin=next
  access.value=account.value ? 'account' : initial
  show('access')
}
async function signedIn(registered=false) {
  locked.value=true
  exitDemo()
  await refresh(true)
  show('')
  if (!account.value) {
    notify(offline.value?'Не удалось загрузить план. Проверьте соединение.':'Разрешите cookie и повторите вход.')
    return
  }
  if (afterLogin==='push') openBell()
  else if (registered) go('start')
}
function toggleDemo() {
  if (guide.value) return guide.value.leave('demo')
  switchDemo()
}
function switchDemo() {
  if (saving.value || pending.value) return
  if (demo.value) {
    exitDemo()
    refresh(true)
  } else if (!enterDemo()) return
  created.value=null
  go('day')
}
watch(pending,loading=>{
  if (loading) return
  if (ticket) {
    access.value='approve'
    show('access')
  } else if (props.entry==='demo') toggleDemo()
  else if (props.entry==='login') login()
})
watch([pending,guiding,account,offline],()=>{
  if (!pending.value && guiding.value && !account.value && !offline.value && !dialog.value)
    login('','register')
})
function openBell() {
  exitDemo()
  reminder.value = account.value?.reminder || '09:00'
  try {
    localZone.value = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    localZone.value = ''
  }
  show('push')
}
async function action(callback) {
  busy.value = true
  error.value = ''
  try { await callback() }
  catch(e) { error.value = e.status || e.constructor===Error ? e.message : 'Не удалось выполнить действие. Проверьте соединение и разрешения браузера.' }
  finally { busy.value = false }
}
function push(enabled) {
  action(async()=>{
    await setPush(enabled,account.value,reminder.value,localZone.value)
    await refresh(true)
    show('')
    notify(enabled ? 'Напоминание настроено на '+reminder.value : 'Напоминания отключены')
  })
}
</script>

<template>
  <PlanNav :page="page" :account="account" :pending="pending||saving" :demo="demo" @demo="toggleDemo" @select="selectSection" @account="login()" @notifications="openBell"/>
  <main class="shell" :class="{planning:guiding}">
    <div v-if="!demo && (offline||unsent) && !saving && !conflict" role="status" class="offline">
      <CloudOff :size="18"/>
      <span>{{unsent?'Изменения ждут отправки. Не закрывайте вкладку.':'Нет связи с сервером.'}}</span>
      <button class="subtle" @click="refresh(true)">Повторить</button>
    </div>
    <section v-if="demo" class="panel saved demo">
      <div><h3>Демонстрационный режим</h3><p>Изменения остаются в этом браузере и не влияют на ваш план.</p></div>
      <button class="primary" @click="go('start')">Создать свою цель</button>
      <button class="subtle" @click="toggleDemo">Выйти из демо</button>
    </section>
    <section v-if="!demo && conflict" class="panel saved" role="alert">
      <div><h3>План изменён на другом устройстве</h3><p>Выберите, какую версию оставить. Вторая версия будет заменена.</p></div>
      <button class="subtle" @click="resolve(false)">С другого устройства</button>
      <button class="primary" @click="resolve(true)">Из этой вкладки</button>
    </section>
    <section v-else-if="!pending && !demo && !account" class="welcome">
      <header class="hero compact"><h1>С чего начнём?</h1></header>
      <div class="panel">
        <h2>Создайте первую цель</h2>
        <p>Выберите, чего хотите достичь, и наметьте первый шаг на каждый день.</p>
        <div class="welcome-actions">
          <button class="primary" :disabled="offline" @click="guiding?login('','register'):go('start')"><Plus/>Создать цель</button>
          <button class="subtle" @click="toggleDemo"><BookOpen/>Попробовать на примере</button>
        </div>
        <small>Демонстрационная цель останется только в этом браузере.</small>
        <p>Уже есть аккаунт? <button :disabled="offline" @click="login()">Войти</button></p>
      </div>
    </section>
    <GoalGuide ref="guide" v-else-if="guiding && !pending && account" :key="owner" :count="goals.length" :today="today"
      :goals="goals" :initial="plan.guide" :saving="saving||!!conflict" :store="storeStep" :finish="finishGuide" @leave="leaveGuide"/>
    <template v-else-if="!pending">
    <section class="hero" :class="{compact:!isDay}">
      <div v-if="page!=='goals'" class="date">
        <button class="icon" title="Назад" @click="movePeriod(-1)"><ChevronLeft/></button>
        <label>{{isDay ? dateLabel : formatDay(monday)+' — '+formatDay(week[6].key)}}
          <input type="date" aria-label="Выбрать дату" :value="isDay ? selected : monday" @change="e=>{if(e.target.value)selectDay(e.target.value)}" @click="$event.target.showPicker?.()">
        </label>
        <button class="icon" title="Вперёд" @click="movePeriod(1)"><ChevronRight/></button>
      </div>
      <h1>{{title}}</h1>
      <template v-if="isDay">
        <div class="day-status">Сделано · {{dayStatus.done}} <span v-if="dayStatus.partial">В процессе · {{dayStatus.partial}}</span></div>
      </template>
      <a v-else-if="page==='goals' && !demo" class="primary" href="/#start" @click.exact.prevent="go('start')"><Plus/>Новая цель</a>
    </section>

    <section v-if="created && isDay" class="saved panel">
      <div>
        <h3>{{unsent?'План ждёт отправки':'План сохранён'}}</h3>
        <p>Первое действие {{created.first===today?'сегодня':'— '+formatDay(created.first)}}. {{created.message}}</p>
      </div>
      <button v-if="account && !account.reminder" class="subtle" @click="openBell"><Bell/>Настроить напоминание</button>
      <button class="icon" title="Скрыть" @click="created=null"><X/></button>
    </section>
    <div class="layout" v-if="page!=='goals'">
      <DayList v-if="isDay" :list="remaining" :goals="goalMap" :disabled="saving||pending"
        :day="selected" @log="logEffort" @edit="editTask" @toggle="toggle" @goal="editGoal">
        <button class="primary" @click="editTask()"><Plus/>{{goals.length?'Добавить':'Создать цель'}}</button>
      </DayList>
      <section v-else class="results">
        <div class="report-heading">
          <h2>{{monday>today?'План недели':'Итоги по целям'}}</h2>
        </div>
        <button v-if="unreviewed" class="subtle return-week" @click="shiftWeek(-1)">
          <ChevronLeft/>Разобрать прошлую неделю
        </button>
        <GoalChecks :reports="reports" @check="checkGoal" @review="openReview"/>
      </section>
      <aside>
        <section class="panel calendar">
          <div class="panel-title">
            <h2>{{currentWeek?'Эта неделя':formatDay(monday)+' — '+formatDay(week[6].key)}}</h2>
            <div class="arrows">
              <button class="icon" title="Предыдущая неделя" @click="shiftWeek(-1)"><ChevronLeft/></button>
              <button class="icon" title="Следующая неделя" @click="shiftWeek(1)"><ChevronRight/></button>
            </div>
          </div>
          <div class="week">
            <button v-for="d in week" :key="d.key" :aria-pressed="d.key===selected" :aria-current="d.key===today?'date':undefined"
              @click="pickCalendarDay(d.key, $event.currentTarget)" :title="d.label" :aria-label="d.name+' '+d.label">
              {{d.name}}<span :style="{'--angle':d.progress+'%'}"><b>{{d.day}}</b></span>
            </button>
          </div>
        </section>
        <DayList v-if="isDay" finished :list="finished" :goals="goalMap" :disabled="saving||pending"
          :day="selected" @log="logEffort" @edit="editTask" @toggle="toggle" @goal="editGoal"/>
        <template v-else>
          <section class="panel totals">
            <h2>Проверка результатов</h2>
            <p>Действия можно пересматривать каждую неделю. Результат проверяйте в своём ритме.</p>
            <div class="due" v-for="g in goals" :key="g.id">
              <strong>{{g.title}}</strong>
              <small>{{automatic(g)?'Автоматически':dueDate(g)?'Следующий замер · '+formatDay(dueDate(g)):cadence(g)}}</small>
            </div>
            <button v-if="currentWeek" class="all" @click="shiftWeek(-1)">К прошлой неделе <ChevronLeft :size="16"/></button>
            <button v-else class="all" @click="monday=mondayOf(today)">К текущей неделе <ChevronRight :size="16"/></button>
          </section>
          <section class="panel notes">
            <h2>Заметки недели</h2>
            <p v-if="plan.reviews[monday]?.result">{{plan.reviews[monday].result}}</p>
            <p v-if="plan.reviews[monday]?.adjust">{{plan.reviews[monday].adjust}}</p>
            <p v-if="!plan.reviews[monday]?.result && !plan.reviews[monday]?.adjust">Что общего вы заметили за неделю? Что хочется взять с собой в следующую?</p>
            <button class="subtle" @click="review"><Pencil/>{{plan.reviews[monday]?.result||plan.reviews[monday]?.adjust?'Изменить заметки':'Записать мысли'}}</button>
          </section>
        </template>
      </aside>
    </div>
    <section v-else class="goals">
      <article v-for="g in goals" :key="g.id" class="panel" :class="'color'+g.icon">
        <div class="panel-title"><span class="tile"><component :is="icons[g.icon]"/></span><h2>{{g.title}}</h2><button class="icon" title="Изменить цель" @click="editGoal(g)"><Pencil/></button></div>
        <p><span v-if="g.example" class="example-label">Пример</span>{{automatic(g)?'Сумма действий':cadence(g)}}<span v-if="dueDate(g)"> · {{formatDay(dueDate(g))}}</span></p>
        <div class="metric">{{g.value}} → {{g.target}} {{g.unit}} <b>{{goalProgress(g)}}%</b></div>
        <div class="track"><span :style="{width:goalProgress(g)+'%'}"></span></div>
        <p>К {{formatDay(g.due,{day:'numeric',month:'long',year:'numeric'})}}</p>
        <button class="all" v-if="!automatic(g)" @click="measureNow(g)">Записать результат <Pencil :size="15"/></button>
        <h3>Действия</h3>
        <p v-if="automatic(g) && !activeTasks(g).some(t=>contributes(t,g))">Для автоматического подсчёта добавьте действие с количеством в единицах цели ({{g.unit}}).</p>
        <button class="linked" v-for="t in currentTasks(g)" :key="t.id" @click="editTask(t)">
          <Repeat2 :size="16"/><span>{{t.title}}<small v-if="t.effort">{{t.effort.amount}} {{t.effort.unit}} {{automatic(g) && !contributes(t,g)?'· отдельно от суммы':''}}</small><small v-if="t.until">До {{formatDay(t.until)}} включительно</small></span><ChevronRight :size="16"/>
        </button>
        <details v-if="plannedTasks(g).length">
          <summary>Будущие изменения · {{plannedTasks(g).length}}</summary>
          <button class="linked" v-for="t in plannedTasks(g)" :key="t.id" @click="editTask(t)">{{t.title}} · с {{formatDay(t.start)}}<ChevronRight :size="16"/></button>
        </details>
        <button class="subtle" @click="editTask(null,g.id)"><Plus/>Добавить действие</button>
      </article>
      <div v-if="!goals.length" class="panel empty"><h2>Поставьте первую цель</h2><p>Опишите, куда хотите прийти, как измерите результат и что будете делать каждый день.</p></div>
    </section>
    </template>
  </main>

  <dialog ref="modal" :class="{wide:dialog==='weekly'}" @cancel.prevent="close" @click.self="close">
    <div class="modal">
      <button v-if="!locked" class="icon close" title="Закрыть" @click="close"><X/></button>
      <WeeklyReview v-if="dialog==='weekly'" :info="reviewed" :saving="saving" :save="commitReview"/>
      <form v-if="dialog==='task'||dialog==='goal'" @submit.prevent="saveItem">
        <h2>{{dialog==='goal'?(draft.id?'Изменить цель':'Новая цель'):(draft.id?'Изменить действие':'Новое действие')}}</h2>
        <template v-if="dialog==='goal'">
          <label>Цель<input autofocus required v-model.trim="draft.title" maxlength="70" placeholder="Пробежать полумарафон"></label>
          <details v-if="draft.vision||draft.obstacle||draft.approach">
            <summary>Прежние заметки о цели</summary>
            <p>{{draft.vision}}</p><p>{{draft.obstacle}}</p><p>{{draft.approach}}</p>
          </details>
          <div class="choices"><button type="button" v-for="(icon,i) in icons" :key="i" class="tile" :class="['color'+i,{picked:draft.icon===i}]" @click="draft.icon=i" :aria-label="'Значок '+(i+1)"><component :is="icon"/></button></div>
          <MeasurementFields v-model="draft" :today="today" editing :measured="measured(draft.id)" :current="resultAt(plan,draft,today)"/>
          <p v-if="automatic(draft) && !plan.tasks.some(t=>contributes(t,draft))">Пока нет действий в единицах цели. После сохранения добавьте действие с объёмом «{{draft.unit}}».</p>
        </template>
        <template v-else>
          <label>Что я сделаю?<input autofocus required v-model.trim="draft.title" maxlength="130" placeholder="Например, пройду 5 000 шагов"></label>
          <label>Для какой цели?<select v-model="draft.goal" :disabled="!!draft.entries || !!draft.done.length" @change="syncActionUnit"><option v-for="g in goals" :key="g.id" :value="g.id">{{g.title}}</option></select></label>
          <div class="fields">
            <label>Дата начала<input type="date" required v-model="draft.start" :disabled="!!draft.until || !!draft.entries || !!draft.done.length"></label>
            <label>Время<input type="time" v-model="draft.time"></label>
          </div>
          <EffortFields v-model="draft.effort" :entries="draft.entries" :unit="sumUnit"/>
          <p v-if="automatic(taskGoal) && draft.effort && !sumUnit">Единицы отличаются от цели. Этот объём учитывается отдельно.</p>
          <div>Повторение</div>
          <div class="choices">
            <button v-for="(day,i) in weekdays" :key="i" type="button" :class="{picked:draft.days.includes(i)}" @click="draft.days=draft.days.includes(i)?draft.days.filter(d=>d!==i):[...draft.days,i]">{{day}}</button>
          </div>
          <p>{{draft.days.length===7?'Каждый день':draft.days.length?'В выбранные дни недели':'Один раз в дату начала'}}</p>
        </template>
        <div class="actions">
          <button v-if="draft.id" type="button" class="danger icon" title="Удалить" @click="show('remove')"><Trash2/></button>
          <button class="primary" :disabled="saving">Сохранить</button>
        </div>
      </form>
      <form v-if="dialog==='log'" @submit.prevent="saveEffort">
        <h2>{{draft.title}}</h2>
        <p>{{formatDay(draft.key)}} · План на день — {{draft.target}} {{draft.unit}}</p>
        <label>Всего за день, {{draft.unit}}
          <input autofocus type="number" required min="0" max="1000000" step="any" v-model.number="draft.actual" @focus="$event.target.select()">
        </label>
        <p>{{draft.actual >= draft.target ? 'Действие перейдёт в «Сделано».' : 'Сохраним прогресс. Когда достигнете плана, действие перейдёт в «Сделано».'}}</p>
        <button class="primary" :disabled="saving">Сохранить</button>
      </form>
      <form v-if="dialog==='measure'" @submit.prevent="saveCheck">
        <h2>{{goalMap.get(draft.goal).title}}</h2>
        <p>Сейчас · {{goalMap.get(draft.goal).value}} {{draft.unit}}</p>
        <label>Новый результат, {{draft.unit}}
          <input autofocus required type="number" step="any" min="0" v-model.number="draft.actual" @focus="$event.target.select()">
        </label>
        <p>Повторный ввод обновит результат за эту неделю.</p>
        <button class="primary" :disabled="saving">Сохранить</button>
      </form>
      <form v-if="dialog==='check'" @submit.prevent="saveCheck">
        <h2>{{goalMap.get(draft.goal).title}}</h2>
        <p>Неделя с {{formatDay(draft.week)}} · укажите общий результат на момент проверки.</p>
        <div class="fields">
          <label>Ориентир, {{draft.unit}}<input type="number" step="any" min="0" v-model.number="draft.expected"></label>
          <label>Результат, {{draft.unit}}<input autofocus type="number" step="any" min="0" :disabled="draft.week>today" v-model.number="draft.actual" placeholder="Позже"></label>
        </div>
        <p>Ориентир можно пропустить. Повторный замер обновит результат за эту неделю.</p>
        <label>Что повлияло на результат?<textarea v-model.trim="draft.lesson" maxlength="400"></textarea></label>
        <label>Что продолжу или изменю?<textarea v-model.trim="draft.adjust" maxlength="400"></textarea></label>
        <button class="primary" :disabled="saving">Сохранить</button>
      </form>
      <form v-if="dialog==='review'" @submit.prevent="saveReview">
        <h2>Заметки недели</h2>
        <label>Что получилось и что помешало?<textarea autofocus maxlength="1000" v-model="draft.result"></textarea></label>
        <label>Что изменить на следующей неделе?<textarea maxlength="1000" v-model="draft.adjust"></textarea></label>
        <button class="primary" :disabled="saving">Сохранить</button>
      </form>
      <template v-if="dialog==='remove'">
        <h2>Удалить «{{draft.title}}»?</h2>
        <p>{{draft.unit?'Удалятся также связанные действия и все отметки.':'Удалятся все повторы этого действия и отметки.'}}</p>
        <div class="actions"><button @click="close">Отмена</button><button class="primary" @click="remove">Удалить</button></div>
      </template>
      <AccessPanel v-if="dialog==='access'" :initial="access" :ticket="ticket" :unsent="unsent"
        @lock="locked=$event" @signed-in="signedIn" @dismiss="close" @notifications="openBell"/>
      <form v-if="dialog==='push'" @submit.prevent="push(true)">
        <h2>Уведомления</h2>
        <template v-if="canPush">
          <p>Ежедневное напоминание о плане на этом устройстве.</p>
          <label>Время напоминания<input type="time" required v-model="reminder"></label>
          <p v-if="localZone">Часовой пояс — {{localZone}}</p>
          <p v-else class="danger">Не удалось определить часовой пояс. Проверьте настройки даты и времени устройства и снова откройте «Уведомления».</p>
          <button v-if="!account" class="primary" type="button" @click="login('push')">Войти и настроить</button>
          <template v-else>
            <button class="primary" :disabled="busy||!localZone"><Bell/>{{account.reminder?'Сохранить время':'Включить уведомления'}}</button>
            <button type="button" v-if="account.reminder" @click="push(false)" :disabled="busy">Отключить на этом устройстве</button>
          </template>
        </template>
        <p v-else-if="!secureContext">Чтобы включить уведомления, откройте сайт через HTTPS.</p>
        <p v-else>В этой вкладке уведомления недоступны.</p>
        <details class="push-help">
          <summary><Smartphone :size="18" aria-hidden="true"/>Настройка на iPhone и iPad<ChevronDown :size="17" aria-hidden="true"/></summary>
          <ol role="list">
            <li><Share aria-hidden="true"/><span>Откройте <b>amgdl.ru</b> в Safari и нажмите <b>«Поделиться»</b>. Кнопка может быть в меню страницы.</span></li>
            <li><SquarePlus aria-hidden="true"/><span>Выберите <b>«На экран „Домой“»</b>. Если есть переключатель «Открыть как веб-приложение», включите его. Нажмите <b>«Добавить»</b>.</span></li>
            <li><img src="/logo-192.png" alt=""><span>Запустите <b>Амигдалу</b> с экрана «Домой», перейдите к плану и войдите в аккаунт.</span></li>
            <li><Bell aria-hidden="true"/><span>Откройте <b>«Ещё» → «Уведомления»</b> и выберите время. Нажмите <b>«Включить уведомления»</b>, затем «Разрешить».</span></li>
          </ol>
          <small>Для iOS и iPadOS 16.4 и новее.</small>
        </details>
      </form>
      <p class="danger" v-if="error" role="alert">{{error}}</p>
      <div v-if="toast" role="status">{{toast}}</div>
    </div>
  </dialog>
  <div v-if="toast&&!dialog" class="toast" role="status">{{toast}}</div>
</template>
