<script setup>
import SwitchField from './ui/SwitchField.vue'
import { canRequestTilt, motionAllowed, tiltAvailable, tiltEnabled, tiltIssue, toggleTilt } from './ui/sceneTilt'
import Modal from './ui/Modal.vue'
import { ref, watch, nextTick } from 'vue'
import { Sun, Target, ChartNoAxesColumn, Ellipsis, BookOpen, UserRound, Bell, Moon, Smartphone, CircleHelp, ChevronRight, Plus, ArrowUp } from 'lucide-vue-next'
import { sections } from './navigation'

const props = defineProps({ page: String, account: Object, pending: Boolean, demo:Boolean })
const emit = defineEmits(['select', 'account', 'notifications', 'demo'])
const icons = { day: Sun, goals: Target, results: ChartNoAxesColumn }
const expanded = ref(false)
const dark = ref(document.documentElement.dataset.theme === 'dark')

function toggleTheme() {
  dark.value = !dark.value
  document.documentElement.dataset.theme = localStorage.theme = dark.value ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]').content = dark.value ? '#121923' : '#faf9f6'
}
function select(event, id) {
  expanded.value = false
  if (id === props.page || props.page === 'start') {
    event.preventDefault()
    emit('select', id)
  }
}
async function choose(action) {
  expanded.value = false
  await nextTick()
  if (action==='top') window.scrollTo(0,0)
  else emit(action)
}
watch(() => props.page, () => { expanded.value = false })
</script>

<template>
  <nav aria-label="Основное меню" :class="{expanded}">
    <a v-for="(icon, id) in icons" :key="id" :href="'/#'+id" class="tab"
      :aria-current="page===id ? 'page' : undefined" @click.exact="select($event, id)">
      <component :is="icon" aria-hidden="true"/>{{sections[id]}}
    </a>
    <Modal v-model:open="expanded" title="Ещё" size="menu">
      <template #trigger>
        <button class="tab"><Ellipsis aria-hidden="true"/>Ещё</button>
      </template>
      <div class="extras">
        <template v-if="page!=='help'">
          <button :disabled="pending" @click="choose('account')">
            <UserRound/><span>{{account ? 'Мой аккаунт' : 'Войти'}}</span><ChevronRight/>
          </button>
          <button :disabled="pending" @click="choose('demo')">
            <BookOpen/>{{demo?'Выйти из демо':'Попробовать на примере'}}<ChevronRight/>
          </button>
          <button v-if="!demo" :disabled="pending" @click="choose('notifications')">
            <Bell/>Уведомления<small v-if="account?.enabled">Вкл.</small><ChevronRight/>
          </button>
        </template>
        <template v-else>
          <a href="/#start" @click="expanded=false"><Plus/>Создать цель<ChevronRight/></a>
          <a href="/#login" @click="expanded=false"><UserRound/>Войти<ChevronRight/></a>
          <a href="/#demo" @click="expanded=false"><BookOpen/>Попробовать на примере<ChevronRight/></a>
        </template>
        <SwitchField :model-value="dark" @update:model-value="toggleTheme">
          <Moon/>Тёмная тема
        </SwitchField>
        <template v-if="dark && tiltAvailable && motionAllowed">
          <SwitchField :model-value="tiltEnabled" @update:model-value="toggleTilt"
            aria-labelledby="tilt-label" aria-describedby="tilt-hint">
            <Smartphone aria-hidden="true"/>
            <span>
              <span id="tilt-label">Параллакс при наклоне</span>
              <small id="tilt-hint">Только до перезапуска приложения</small>
            </span>
          </SwitchField>
          <p v-if="tiltIssue" role="status">{{tiltIssue}}</p>
          <button v-if="tiltIssue && tiltEnabled && canRequestTilt" type="button" class="subtle" @click="toggleTilt(true)">
            Запросить доступ к датчикам
          </button>
        </template>
        <a v-if="page!=='help'" href="/help/" :target="page==='start' ? '_blank' : undefined" rel="noopener" @click="expanded=false">
          <CircleHelp/>О методике<ChevronRight/>
        </a>
        <button v-else @click="choose('top')"><ArrowUp/>В начало статьи</button>
      </div>
    </Modal>
  </nav>
</template>

<style scoped>
nav {
  position:fixed; inset:auto 0 var(--nav-bottom); margin:auto; z-index:3;
  width:min(516px,calc(100% - 2 * var(--gutter,16px))); height:var(--nav-height);
  display:grid; grid-template-columns:1.2fr 1.2fr 1fr .9fr; gap:var(--gap-xs); padding:6px;
  border-radius:var(--radius-panel);
  background:var(--paper); border:1px solid var(--line);
  box-shadow:0 6px 24px #121e3217,0 2px 6px #121e3208;
}
.tab {
  width:100%; gap:9px; font-size:var(--label); font-weight:700; border-radius:18px;
  color:color-mix(in srgb,var(--ink) 35%,var(--muted));
}
.tab svg {width:21px;height:21px}
@media (hover:hover) {
  .tab:hover,.extras :is(button,a):hover {background:var(--soft);color:var(--ink)}
}
nav:not(.expanded) .tab[aria-current],.tab[aria-expanded=true] {
  background:var(--tint);
  color:var(--accent);
}
nav:not(.expanded) .tab[aria-current] svg,.tab[aria-expanded=true] svg {stroke-width:2.5}
.extras {display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap-xs)}
.extras :is(button,a) {
  display:flex;align-items:center;font-weight:650;width:100%;min-height:50px; border-radius:14px; padding:12px;
  color:var(--ink); font-size:var(--body); gap:13px; text-align:left; justify-content:flex-start;
}
.extras svg {width:20px;height:20px}
.extras svg:last-child {width:17px;color:var(--muted);margin-left:auto}
.extras small {display:block;font-weight:550;color:var(--muted);overflow-wrap:anywhere}
.extras .switch-row small {font-size:var(--caption);text-wrap:balance}
.extras button>small {margin-left:auto;color:var(--accent)}
.extras button>small+svg {margin-left:0}
@media (max-width:735px) {
  nav {grid-template-columns:repeat(4,1fr);gap:2px;padding:5px;border-radius:23px}
  .tab {flex-direction:column;gap:3px;font-size:var(--caption)}
  .tab svg {width:21px;height:21px}
}
@media(max-width:360px){.tab{font-size:12px}}
</style>
