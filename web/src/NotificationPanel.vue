<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { DialogTitle, SwitchRoot, SwitchThumb, CollapsibleRoot, CollapsibleTrigger, CollapsibleContent } from 'reka-ui'
import { Bell, ChevronDown, Smartphone, Share, SquarePlus, Send } from 'lucide-vue-next'
import ChoiceField from './ui/ChoiceField.vue'
import TimeField from './ui/TimeField.vue'
import { api, canPush, localZone, setPush } from './api'
import { intervals } from './notifications'
import { dateKey, addDays, formatDay } from './plan'

const props = defineProps({account:Object, unsent:Boolean})
const emit = defineEmits(['login','saved','notice','error'])
const busy = defineModel('busy',{type:Boolean})
const secure = window.isSecureContext
const zone = localZone()
const settings = props.account?.settings
const device = props.account?.device
const draft = reactive({
  actions:settings?.actions ?? false, minutes:settings?.minutes ?? 15,
  weekly:!!settings?.weekly, sunday:settings?.weekly ?? '19:00',
  measurement:!!settings?.measurement, check:settings?.measurement ?? '18:00',
  quiet:!!device?.quietFrom, from:device?.quietFrom ?? '23:00', to:device?.quietTo ?? '07:00',
  hideNames:device?.showNames===false
})
const any = computed(()=>draft.actions || draft.weekly || draft.measurement)
const issue = computed(()=>{
  if (!zone) return 'Не удалось определить часовой пояс. Проверьте настройки даты и времени устройства.'
  if (!any.value) return 'Выберите хотя бы один тип уведомлений.'
  if (draft.quiet && draft.from===draft.to) return 'Укажите разное время начала и окончания тихих часов.'
  if ((draft.quiet && (!draft.from || !draft.to)) || (draft.weekly && !draft.sunday) || (draft.measurement && !draft.check))
    return 'Укажите часы и минуты.'
  return ''
})
const preferences = computed(()=>({
  owner:props.account?.id, zone,
  settings:{actions:draft.actions,minutes:draft.minutes,weekly:draft.weekly?draft.sunday:null,measurement:draft.measurement?draft.check:null},
  device:{showNames:!draft.hideNames,quietFrom:draft.quiet?draft.from:null,quietTo:draft.quiet?draft.to:null}
}))
const upcoming = ref('')
watch([preferences,issue],([options,problem],_,cleanup)=>{
  if (problem || !canPush || !props.account) return
  let active = true
  upcoming.value = 'Проверяем расписание…'
  async function preview() {
    try {
      const result = await api('reminder/preview',options)
      if (!active) return
      if (!result?.when) {
        upcoming.value = 'В ближайшие 100 дней напоминаний нет'
        return
      }
      const when = new Date(result.when)
      const key = dateKey(when), today = dateKey(new Date())
      const day = key===today ? 'Сегодня' : key===addDays(today,1) ? 'Завтра' : formatDay(key)
      upcoming.value = day+' в '+when.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})+' · '+result.summary
    } catch { if (active) upcoming.value = 'Не удалось проверить расписание' }
  }
  const timer = setTimeout(preview,200)
  const refresh = setInterval(preview,60000)
  cleanup(()=>{ active=false; clearTimeout(timer); clearInterval(refresh) })
},{immediate:true})

async function submit(mode) {
  if (busy.value || (mode==='save' && issue.value)) return
  busy.value = true
  emit('error','')
  try {
    if (mode==='test') {
      await api('reminder/test',{})
      emit('notice','Пробное уведомление отправлено')
    } else {
      await setPush(props.account,mode==='save' ? preferences.value : null)
      emit('saved',mode==='save' ? 'Настройки уведомлений сохранены' : 'Уведомления на этом устройстве отключены')
    }
  } catch(e) {
    emit('error',e.status || e.constructor===Error ? e.message : 'Проверьте соединение и разрешение браузера на уведомления.')
  } finally { busy.value=false }
}
</script>

<template>
  <form class="notification-panel" @submit.prevent="submit('save')">
    <DialogTitle>Уведомления</DialogTitle>
    <template v-if="canPush && account">
      <section>
        <h3>Для всего аккаунта</h3>
        <SwitchRoot class="switch-row" v-model="draft.actions" :disabled="busy">
          Напоминать о действиях<span class="switch"><SwitchThumb/></span>
        </SwitchRoot>
        <template v-if="draft.actions">
          <ChoiceField label="Когда напоминать" :options="intervals" v-model="draft.minutes" :disabled="busy"/>
          <p>Действия на одно время объединим в одно уведомление. О действиях без времени напоминать не будем.</p>
        </template>
        <SwitchRoot class="switch-row" v-model="draft.weekly" :disabled="busy">
          Недельный разбор<span class="switch"><SwitchThumb/></span>
        </SwitchRoot>
        <TimeField v-if="draft.weekly" label="По воскресеньям, если остались цели для разбора" required v-model="draft.sunday" :disabled="busy"/>
        <SwitchRoot class="switch-row" v-model="draft.measurement" :disabled="busy">
          Замеры результатов<span class="switch"><SwitchThumb/></span>
        </SwitchRoot>
        <TimeField v-if="draft.measurement" label="В день замера, если результат ещё не записан" required v-model="draft.check" :disabled="busy"/>
      </section>
      <section>
        <h3>На этом устройстве · {{account.enabled?'включены':'выключены'}}</h3>
        <p v-if="zone">Часовой пояс — {{zone}}</p>
        <SwitchRoot class="switch-row" v-model="draft.quiet" :disabled="busy">
          Тихие часы<span class="switch"><SwitchThumb/></span>
        </SwitchRoot>
        <template v-if="draft.quiet">
          <div class="quiet">
            <TimeField label="С" required v-model="draft.from" :disabled="busy"/>
            <TimeField label="До" required v-model="draft.to" :disabled="busy"/>
          </div>
          <p>Пропущенные уведомления не придут позже.</p>
        </template>
        <SwitchRoot class="switch-row" v-model="draft.hideNames" :disabled="busy">
          Скрывать названия действий и целей<span class="switch"><SwitchThumb/></span>
        </SwitchRoot>
      </section>
      <p v-if="issue" :class="{danger:any || !zone}" role="status">{{issue}}</p>
      <div v-else class="upcoming" role="status">
        <Bell :size="19"/><div><b>Ближайшее напоминание</b><p>{{upcoming}}</p>
        <p v-if="unsent">Учтены только изменения, сохранённые на сервере.</p></div>
      </div>
      <button class="primary" :disabled="busy || !!issue">{{account.enabled?'Сохранить настройки':'Включить уведомления'}}</button>
      <button v-if="account.enabled" class="subtle" type="button" :disabled="busy" @click="submit('test')"><Send :size="17"/>Отправить пробное уведомление</button>
    </template>
    <template v-else-if="canPush">
      <p>Войдите, чтобы выбрать напоминания о действиях, недельном разборе и замерах результатов.</p>
      <button class="primary" type="button" @click="emit('login')">Войти и настроить</button>
    </template>
    <p v-else-if="!secure">Чтобы включить уведомления, откройте сайт через HTTPS.</p>
    <p v-else>В этой вкладке уведомления недоступны.</p>
    <button v-if="account?.enabled" class="disable" type="button" :disabled="busy" @click="submit('disable')">Отключить на этом устройстве</button>
    <CollapsibleRoot class="push-help">
      <CollapsibleTrigger class="disclosure"><Smartphone :size="18" aria-hidden="true"/>Настройка на iPhone и iPad<ChevronDown :size="17" aria-hidden="true"/></CollapsibleTrigger>
      <CollapsibleContent>
        <ol role="list">
          <li><Share aria-hidden="true"/><span>Откройте <b>amgdl.ru</b> в Safari и нажмите <b>«Поделиться»</b>. Кнопка может быть в меню страницы.</span></li>
          <li><SquarePlus aria-hidden="true"/><span>Выберите <b>«На экран „Домой“»</b>. Если есть переключатель «Открыть как веб-приложение», включите его. Нажмите <b>«Добавить»</b>.</span></li>
          <li><img src="/logo-192.png" alt=""><span>Запустите <b>Амигдалу</b> с экрана «Домой», перейдите к плану и войдите в аккаунт.</span></li>
          <li><Bell aria-hidden="true"/><span>Откройте <b>«Ещё» → «Уведомления»</b>, выберите напоминания и нажмите <b>«Включить уведомления»</b>, затем «Разрешить».</span></li>
        </ol>
        <small>Для iOS и iPadOS 16.4 и новее.</small>
      </CollapsibleContent>
    </CollapsibleRoot>
  </form>
</template>
<style scoped>
.modal .notification-panel{gap:12px}
section{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}
section+section{padding-top:16px;border-top:1px solid var(--line)}
h3{margin:0;font-size:15px}
.switch-row,.disable{min-height:44px}
.disable{color:var(--accent)}
.quiet{display:grid;grid-template-columns:repeat(auto-fit,minmax(158px,1fr));gap:10px}
.upcoming{display:flex;align-items:center;gap:12px;padding:13px;border-radius:14px;background:var(--soft)}
.upcoming svg{color:var(--accent)}
</style>
