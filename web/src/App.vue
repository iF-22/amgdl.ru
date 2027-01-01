<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { Sun, Moon, Bell, UserRound, ChartNoAxesColumn, Target, Check, Plus, ChevronLeft, ChevronRight, ArrowUpRight, Clock3, Ellipsis, X, Pencil, Trash2, ArrowRight, Repeat2, LogOut, Mail, CloudOff } from 'lucide-vue-next'
import { dateKey, parseDay, addDays, formatDay, weekday, weekdays, percent, occurs, icons, blank } from './plan'
import { usePlan } from './usePlan'
import { api, canPush, setPush } from './api'

const dark = ref(document.documentElement.dataset.theme === 'dark')
function toggleTheme() {
  dark.value = !dark.value
  document.documentElement.dataset.theme = localStorage.theme = dark.value ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]').content = dark.value ? '#121923' : '#faf9f6'
}
const tabs = [['Мой день',Sun],['Мои цели',Target],['Итоги',ChartNoAxesColumn]]
const page = ref(0), today = ref(dateKey(new Date())), selected = ref(today.value)
const dialog = ref(''), modal = ref(null), toast = ref(''), error = ref('')
let timeout
function notify(text) {
  clearTimeout(timeout)
  toast.value = text
  timeout = setTimeout(()=>toast.value='',5000)
}
const {plan,account,change,refresh,pending,saving,offline} = usePlan(dialog,notify)
const busy = ref(false)
function show(name) {
  error.value = ''
  dialog.value = name
  nextTick(() => {
    if (name && !modal.value.open) modal.value.showModal()
    if (name) modal.value.querySelector('[autofocus]')?.focus()
  })
}
function close() { if (!busy.value && !saving.value) dialog.value='' }
watch(dialog, value => { if (!value) modal.value.close() })
function go(n) {
  page.value = n
  if (n===0) selected.value = today.value
  window.scrollTo(0,0)
}
function updateDay() {
  const now = dateKey(new Date())
  if (selected.value===today.value) selected.value = now
  today.value = now
}
setInterval(updateDay,30000)
document.addEventListener('visibilitychange',updateDay)
navigator.serviceWorker?.addEventListener('message',e=>{ if (e.data==='today') go(0) })

const title = computed(()=> {
  if (page.value) return tabs[page.value][0]
  const relative = ['Вчера','Сегодня','Завтра'].find((_,i)=>addDays(today.value,i-1)===selected.value)
  return relative || formatDay(selected.value)
})
const dateLabel = computed(()=> {
  const label = formatDay(selected.value, {weekday:'long',day:'numeric',month:'long', ...(selected.value.slice(0,4)!==today.value.slice(0,4) ? {year:'numeric'} : {})})
  return label[0].toUpperCase()+label.slice(1)
})
const goals = computed(()=>plan.value.goals)
const goalFor = id => goals.value.find(g=>g.id===id)
const tasksFor = key => plan.value.tasks.filter(t=>occurs(t,key)).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))
const tasks = computed(()=>tasksFor(selected.value))
const complete = t => t.done.includes(selected.value)
const done = computed(()=>tasks.value.filter(complete).length)
const monday = computed(()=>addDays(selected.value,-weekday(selected.value)))
const week = computed(()=> weekdays.map((name,i)=>{
  const key = addDays(monday.value,i)
  const list = tasksFor(key)
  const count = list.filter(t=>t.done.includes(key)).length
  return {name,key,day:parseDay(key).getDate(),count,total:list.length,progress:percent(count,list.length)}
}))
const weekDone = computed(()=>week.value.reduce((sum,d)=>sum+d.count,0))
const weekTotal = computed(()=>week.value.reduce((sum,d)=>sum+d.total,0))
function toggle(t) {
  const key = selected.value
  change(p=>{
    const task = p.tasks.find(item=>item.id===t.id)
    if (task.done.includes(key)) task.done = task.done.filter(d=>d!==key)
    else task.done.push(key)
  })
}
const draft = ref({})
const copy = v=>JSON.parse(JSON.stringify(v))
const newId = ()=>crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
function editGoal(goal) {
  draft.value = goal ? copy(goal) : {title:'', vision:'', icon:goals.value.length%icons.length, target:100, value:0, unit:'%', due:addDays(today.value,365)}
  show('goal')
}
function editTask(task, goalId) {
  if (!goals.value.length) return editGoal()
  draft.value = task ? copy(task) : {title:'',goal:goalId||goals.value[0].id,time:'',start:selected.value,days:[0,1,2,3,4,5,6],done:[]}
  show('task')
}
async function saveItem() {
  const item = copy(draft.value)
  const isGoal = dialog.value==='goal'
  if (!item.title.trim() || (isGoal && !item.unit.trim())) { error.value='Заполните все обязательные поля.'; return }
  const created = !item.id
  if (created) item.id = newId()
  if (await change(p=>{
    const list = isGoal ? p.goals : p.tasks
    if (created) list.push(item)
    else list.splice(list.findIndex(i=>i.id===item.id),1,item)
  })) {
    if (isGoal && created) editTask(null,item.id)
    else close()
  }
}
async function remove() {
  const {id} = draft.value
  if (await change(p=>{
    p.tasks = p.tasks.filter(t=>t.id!==id && t.goal!==id)
    p.goals = p.goals.filter(g=>g.id!==id)
  })) close()
}
function review() {
  draft.value = copy(plan.value.reviews[monday.value] || {result:'',adjust:''})
  show('review')
}
async function saveReview() {
  if (await change(p=>p.reviews[monday.value]=copy(draft.value))) close()
}
const email = ref(''), code = ref(''), reminder = ref('09:00'), resend = ref(0)
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
let afterLogin = ''
function login(next='') {
  afterLogin = next
  code.value = ''
  show(account.value?'account':'login')
}
function openBell() {
  reminder.value = account.value?.reminder || '09:00'
  show('push')
}
async function action(callback) {
  busy.value = true
  error.value = ''
  try { await callback() }
  catch(e) { error.value = e.status || e.constructor===Error ? e.message : 'Не удалось выполнить действие. Проверьте соединение и разрешения браузера.' }
  finally { busy.value = false }
}
function sendCode() {
  action(async()=>{
    await api('code',{email:email.value})
    code.value=''
    resend.value=60
    const timer=setInterval(()=>{ if (--resend.value<=0) clearInterval(timer) },1000)
    show('code')
  })
}
function verify() {
  action(async()=>{
    const local = plan.value
    await api('verify',{email:email.value,code:code.value})
    await refresh(true)
    if (!account.value) throw new Error('Включите cookie и повторите вход.')
    if (account.value.revision===0 && localStorage.guestPlan && local.goals.length) {
      draft.value=local
      show('import')
    } else finishLogin()
  })
}
function finishLogin() {
  if (afterLogin==='push') show('push')
  else show('')
}
async function importGuest() {
  if (await change(p=>Object.assign(p,draft.value))) {
    localStorage.removeItem('guestPlan')
    finishLogin()
  }
}
function logout() {
  action(async()=>{
    await api('logout',{})
    location.reload()
  })
}
function push(enabled) {
  action(async()=>{
    await setPush(enabled,account.value, reminder.value)
    await refresh(true)
    show('')
    notify(enabled ? 'Напоминание настроено на '+reminder.value : 'Напоминания отключены')
  })
}
</script>

<template>
  <header>
    <div class="shell top">
      <button class="brand" @click="go(0)"><img src="/mark.svg" alt="">Амигдала</button>
      <nav aria-label="Основное меню">
        <button v-for="([name,icon],i) in tabs" :key="i" :class="{active:page===i}" @click="go(i)">
          <component :is="icon" :size="19"/>{{name}}
        </button>
      </nav>
      <div class="tools">
        <button class="icon" :title="dark?'Светлая тема':'Тёмная тема'" @click="toggleTheme"><component :is="dark?Sun:Moon"/></button>
        <button class="icon" title="Уведомления" :class="{dot:account?.reminder}" @click="openBell"><Bell/></button>
        <span class="divider"></span>
        <button v-if="account" class="avatar" :title="account.email" @click="login()">{{account.email[0].toUpperCase()}}</button>
        <button v-else class="signin" @click="login()" :disabled="pending"><UserRound :size="17"/>Войти</button>
      </div>
    </div>
  </header>
  <main class="shell">
    <div v-if="offline" class="offline"><CloudOff :size="16"/> Нет связи с сервером. {{account?'Синхронизация приостановлена.':'Открыт локальный план.'}}</div>
    <section class="hero" :class="{compact:page!==0}">
      <div v-if="page!==1" class="date">
        <button class="icon" title="Назад" @click="selected=addDays(selected,page?-7:-1)"><ChevronLeft/></button>
        <label>{{page ? formatDay(monday)+' — '+formatDay(week[6].key) : dateLabel}}
          <input type="date" aria-label="Выбрать дату" :value="selected" @change="e=>{if(e.target.value)selected=e.target.value}" @click="$event.target.showPicker?.()">
        </label>
        <button class="icon" title="Вперёд" @click="selected=addDays(selected,page?7:1)"><ChevronRight/></button>
      </div>
      <h1>{{title}}</h1>
      <template v-if="!page">
        <div class="progress-label"><span>Выполнено <b>{{done}} из {{tasks.length}}</b></span><b>{{percent(done,tasks.length)}}%</b></div>
        <div class="track"><div :style="{width:percent(done,tasks.length)+'%'}"></div></div>
      </template>
      <button v-else-if="page===1" class="primary" @click="editGoal()"><Plus/>Новая цель</button>
    </section>

    <div class="layout" v-if="page!==1">
      <section v-if="!page" class="panel intentions">
        <div class="panel-title">
          <h2>Намерения на день</h2>
          <button class="primary" @click="editTask()"><Plus/>{{goals.length?'Добавить':'Создать цель'}}</button>
        </div>
        <div v-if="!tasks.length" class="empty">
          <Target :size="36"/>
          <h3>{{goals.length?'На этот день пока нет намерений':'С чего начнём?'}}</h3>
          <p>{{goals.length?'Добавьте шаг, который приблизит вас к цели.':'Выберите личную цель и решите, что будете делать для неё каждый день.'}}</p>
        </div>
        <div v-for="t in tasks" :key="t.id" class="task" :class="{done:complete(t)}">
          <button class="check" :aria-pressed="complete(t)" :aria-label="'Выполнено — '+t.title" :disabled="saving||pending" @click="toggle(t)">
            <Check v-if="complete(t)" :size="16" stroke-width="3"/>
          </button>
          <div class="task-body">
            <button class="task-name" @click="editTask(t)">{{t.title}}</button>
            <button class="tag" :class="'color'+goalFor(t.goal).icon" @click="editGoal(goalFor(t.goal))">
              <component :is="icons[goalFor(t.goal).icon]" :size="14"/>{{goalFor(t.goal).title}}
            </button>
          </div>
          <span class="time" v-if="t.time"><Clock3 :size="15"/>{{t.time}}</span>
          <button class="icon more" :title="'Изменить — '+t.title" @click="editTask(t)"><Ellipsis/></button>
        </div>
      </section>
      <section v-else class="panel results">
        <div class="panel-title"><h2>Итоги недели</h2><button class="icon" title="Записать итоги" @click="review"><Pencil/></button></div>
        <p>Выполнено {{weekDone}} из {{weekTotal}} намерений за неделю</p>
        <div class="chart">
          <div v-for="d in week" :key="d.key"><span>{{d.count}}/{{d.total}}</span><div class="bar"><i :style="{height:d.progress+'%'}"></i></div>{{d.name}}</div>
        </div>
        <h3>Что получилось и что помешало?</h3>
        <p>{{plan.reviews[monday]?.result || 'Запишите, какие действия приблизили вас к цели.'}}</p>
        <h3>Что изменить на следующей неделе?</h3>
        <p>{{plan.reviews[monday]?.adjust || 'Выберите одно изменение и скорректируйте намерения.'}}</p>
        <button class="primary" @click="review"><Pencil/>{{plan.reviews[monday]?'Изменить итоги':'Подвести итоги'}}</button>
      </section>
      <aside>
        <section class="panel calendar">
          <div class="panel-title">
            <h2>{{week.some(d=>d.key===today)?'Эта неделя':formatDay(monday)+' — '+formatDay(week[6].key)}}</h2>
            <div class="arrows">
              <button class="icon" title="Предыдущая неделя" @click="selected=addDays(selected,-7)"><ChevronLeft/></button>
              <button class="icon" title="Следующая неделя" @click="selected=addDays(selected,7)"><ChevronRight/></button>
            </div>
          </div>
          <div class="week">
            <button v-for="d in week" :key="d.key" :class="{chosen:d.key===selected}" @click="selected=d.key;page=0" :title="formatDay(d.key)+' · '+d.count+' из '+d.total">
              {{d.name}}<span :style="{'--angle':d.progress+'%'}"><b>{{d.day}}</b></span>
            </button>
          </div>
        </section>
        <section class="panel summary">
          <div class="panel-title"><h2>Мои цели</h2><button class="all" @click="go(1)">Все цели <ArrowUpRight :size="17"/></button></div>
          <button v-if="!goals.length" class="subtle" @click="editGoal()"><Plus/>Новая цель</button>
          <button v-for="g in goals.slice(0,3)" :key="g.id" class="goal-line" :class="'color'+g.icon" @click="editGoal(g)">
            <span class="tile"><component :is="icons[g.icon]"/></span>
            <span class="details"><span class="metric"><strong>{{g.title}}</strong>{{percent(g.value,g.target)}}%</span>
              <span class="track"><span :style="{width:percent(g.value,g.target)+'%'}"></span></span>
            </span>
          </button>
        </section>
      </aside>
    </div>
    <section v-else class="goals">
      <article v-for="g in goals" :key="g.id" class="panel" :class="'color'+g.icon">
        <div class="panel-title"><span class="tile"><component :is="icons[g.icon]"/></span><h2>{{g.title}}</h2><button class="icon" title="Изменить цель" @click="editGoal(g)"><Pencil/></button></div>
        <p>{{g.vision}}</p>
        <div class="metric">{{g.value}} из {{g.target}} {{g.unit}} <b>{{percent(g.value,g.target)}}%</b></div>
        <div class="track"><span :style="{width:percent(g.value,g.target)+'%'}"></span></div>
        <p>К {{formatDay(g.due,{day:'numeric',month:'long',year:'numeric'})}}</p>
        <h3>Намерения</h3>
        <button class="linked" v-for="t in plan.tasks.filter(t=>t.goal===g.id)" :key="t.id" @click="editTask(t)">
          <Repeat2 :size="16"/>{{t.title}}<ChevronRight :size="16"/>
        </button>
        <button class="subtle" @click="editTask(null,g.id)"><Plus/>Добавить намерение</button>
      </article>
      <div v-if="!goals.length" class="panel empty"><h2>Поставьте первую цель</h2><p>Опишите, куда хотите прийти, как измерите результат и что будете делать каждый день.</p></div>
    </section>
    <footer v-if="!account"><span>Гостевой план · {{!plan.goals.length?'Только на этом устройстве':'Сохраняется на этом устройстве'}}</span>
      <button v-if="plan.goals.length" @click="show('reset')">Начать с чистого листа</button>
    </footer>
  </main>

  <dialog ref="modal" @cancel.prevent="close" @click.self="close">
    <div class="modal">
      <button class="icon close" title="Закрыть" @click="close"><X/></button>
      <form v-if="dialog==='task'||dialog==='goal'" @submit.prevent="saveItem">
        <h2>{{dialog==='goal'?(draft.id?'Изменить цель':'Новая цель'):(draft.id?'Изменить намерение':'Новое намерение')}}</h2>
        <template v-if="dialog==='goal'">
          <label>Цель<input autofocus required v-model.trim="draft.title" maxlength="70" placeholder="Пробежать полумарафон"></label>
          <label>Зачем мне это?<textarea v-model.trim="draft.vision" maxlength="400" placeholder="Каким я хочу видеть своё будущее?"></textarea></label>
          <div class="choices"><button type="button" v-for="(icon,i) in icons" :key="i" class="tile" :class="['color'+i,{picked:draft.icon===i}]" @click="draft.icon=i" :aria-label="'Значок '+(i+1)"><component :is="icon"/></button></div>
          <div class="fields">
            <label>Сейчас<input type="number" step="any" min="0" max="1000000000" required v-model.number="draft.value"></label>
            <label>Цель<input type="number" step="any" min="0.001" max="1000000000" required v-model.number="draft.target"></label>
            <label>Единица<input required v-model.trim="draft.unit" maxlength="18"></label>
          </div>
          <label>Срок<input type="date" required v-model="draft.due"></label>
          <p>Обновляйте результат в поле «Сейчас». Намерения учитываются отдельно.</p>
        </template>
        <template v-else>
          <label>Что я сделаю?<input autofocus required v-model.trim="draft.title" maxlength="130" placeholder="Например, пройду 5 000 шагов"></label>
          <label>Для какой цели?<select v-model="draft.goal"><option v-for="g in goals" :key="g.id" :value="g.id">{{g.title}}</option></select></label>
          <div class="fields">
            <label>Дата начала<input type="date" required v-model="draft.start"></label>
            <label>Время<input type="time" v-model="draft.time"></label>
          </div>
          <div>Повторение</div>
          <div class="choices">
            <button v-for="(day,i) in weekdays" :key="i" type="button" :class="{picked:draft.days.includes(i)}" @click="draft.days=draft.days.includes(i)?draft.days.filter(d=>d!==i):[...draft.days,i]">{{day}}</button>
          </div>
          <p>{{draft.days.length===7?'Каждый день':draft.days.length?'В выбранные дни недели':'Один раз в дату начала'}}</p>
        </template>
        <div class="actions">
          <button v-if="draft.id" type="button" class="danger icon" title="Удалить" @click="show('remove')"><Trash2/></button>
          <button class="primary" :disabled="saving">{{dialog==='goal'&&!draft.id?'Сохранить и добавить намерение':'Сохранить'}}</button>
        </div>
      </form>
      <form v-if="dialog==='review'" @submit.prevent="saveReview">
        <h2>Итоги недели</h2>
        <label>Что получилось и что помешало?<textarea autofocus maxlength="1000" v-model="draft.result"></textarea></label>
        <label>Что изменить на следующей неделе?<textarea maxlength="1000" v-model="draft.adjust"></textarea></label>
        <button class="primary" :disabled="saving">Сохранить</button>
      </form>
      <template v-if="dialog==='remove'||dialog==='reset'">
        <h2>{{dialog==='reset'?'Очистить гостевой план?':'Удалить «'+draft.title+'»?'}}</h2>
        <p>{{dialog==='reset'?'Все локальные цели, намерения и итоги будут удалены.':draft.unit?'Удалятся также связанные намерения и все отметки.':'Удалятся все повторы этого намерения и отметки.'}}</p>
        <div class="actions"><button @click="close">Отмена</button><button class="primary" @click="dialog==='reset'?change(p=>Object.assign(p,blank())).then(ok=>ok&&close()):remove()">Удалить</button></div>
      </template>
      <form v-if="dialog==='login'" @submit.prevent="sendCode">
        <h2>Вход или регистрация</h2>
        <p>Получите код на почту, чтобы открыть свой план на любом устройстве. Новый аккаунт создадим после подтверждения.</p>
        <label>Электронная почта<input autofocus type="email" required autocomplete="email" v-model.trim="email" placeholder="name@example.com"></label>
        <button class="primary" :disabled="busy"><Mail/>{{busy?'Отправляем…':'Получить код'}}</button>
      </form>
      <form v-if="dialog==='code'" @submit.prevent="verify">
        <h2>Проверьте почту</h2><p>Код отправлен на {{email}} и действует 10 минут.</p>
        <input aria-label="Код из письма" autofocus required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" v-model="code" placeholder="000000">
        <button class="primary" :disabled="busy">Войти <ArrowRight/></button>
        <button type="button" :disabled="busy||resend>0" @click="sendCode">Отправить ещё раз {{resend?'через '+resend+' с':''}}</button>
        <button type="button" @click="show('login')">Изменить почту</button>
      </form>
      <template v-if="dialog==='account'">
        <h2>Мой аккаунт</h2><b>{{account?.email}}</b>
        <p>Цели, намерения и итоги синхронизируются между устройствами. Тема и уведомления настраиваются отдельно.</p>
        <button class="subtle" @click="openBell"><Bell/>Уведомления</button>
        <button @click="logout" :disabled="busy"><LogOut :size="17"/>Выйти на этом устройстве</button>
      </template>
      <template v-if="dialog==='import'">
        <h2>Перенести гостевой план?</h2>
        <p>В аккаунт попадут все цели, намерения и отметки с этого устройства, включая примеры.</p>
        <button class="primary" :disabled="saving" @click="importGuest">Перенести</button>
        <button @click="finishLogin">Начать с пустого плана</button>
      </template>
      <form v-if="dialog==='push'" @submit.prevent="push(true)">
        <h2>Уведомления</h2>
        <p>Ежедневное напоминание о намерениях на этом устройстве.</p>
        <template v-if="canPush">
          <label>Время напоминания<input type="time" required v-model="reminder"></label>
          <p>Часовой пояс — {{localZone}}</p>
          <button v-if="!account" class="primary" type="button" @click="login('push')">Войти и настроить</button>
          <template v-else>
            <button class="primary" :disabled="busy"><Bell/>{{account.reminder?'Сохранить время':'Включить уведомления'}}</button>
            <button type="button" v-if="account.reminder" @click="push(false)" :disabled="busy">Отключить на этом устройстве</button>
          </template>
        </template>
        <p v-else>Push недоступны. Откройте сайт через HTTPS в браузере с поддержкой уведомлений. На iPhone и iPad добавьте сайт на экран «Домой» и запустите оттуда.</p>
      </form>
      <p class="danger" v-if="error" role="alert">{{error}}</p>
      <div v-if="toast" role="status">{{toast}}</div>
    </div>
  </dialog>
  <div v-if="toast&&!dialog" class="toast" role="status">{{toast}}</div>
</template>
