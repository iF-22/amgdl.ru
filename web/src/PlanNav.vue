<script setup>
import { ref, watch } from 'vue'
import { Sun, Target, ChartNoAxesColumn, Ellipsis, BookOpen, UserRound, Bell, Moon, CircleHelp, ChevronRight, Plus, ArrowUp } from 'lucide-vue-next'
import { sections } from './navigation'

const props = defineProps({ page: String, account: Object, pending: Boolean, demo:Boolean })
const emit = defineEmits(['select', 'account', 'notifications', 'demo'])
const icons = { day: Sun, goals: Target, results: ChartNoAxesColumn }
const expanded = ref(false)
const trigger = ref(null)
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
function setExpanded(open) {
  expanded.value = open
  trigger.value.focus({preventScroll:true})
}
function returnToTop() {
  setExpanded(false)
  window.scrollTo(0,0)
}
function focusOut(event) {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) expanded.value = false
}
watch(() => props.page, () => { expanded.value = false })
</script>

<template>
  <div v-if="expanded" class="backdrop" aria-hidden="true" @click="setExpanded(false)"></div>
  <nav aria-label="Основное меню" :class="{expanded}">
    <a v-for="(icon, id) in icons" :key="id" :href="'/#'+id" class="tab"
      :aria-current="page===id ? 'page' : undefined" @click.exact="select($event, id)">
      <component :is="icon" aria-hidden="true"/>{{sections[id]}}
    </a>
    <div class="more-tab" @keydown.esc="setExpanded(false)" @focusout="focusOut">
      <button ref="trigger" class="tab" :aria-expanded="expanded" aria-controls="extras"
        @click="setExpanded(!expanded)"><Ellipsis aria-hidden="true"/>Ещё</button>
      <div v-show="expanded" id="extras" class="extras">
        <template v-if="page!=='help'">
          <button :disabled="pending" @click="setExpanded(false); $emit('account')">
            <UserRound/><span>{{account ? 'Мой аккаунт' : 'Войти'}}</span><ChevronRight/>
          </button>
          <button :disabled="pending" @click="setExpanded(false); $emit('demo')">
            <BookOpen/>{{demo?'Выйти из демо':'Попробовать на примере'}}<ChevronRight/>
          </button>
          <button v-if="!demo" :disabled="pending" @click="setExpanded(false); $emit('notifications')">
            <Bell/>Уведомления<small v-if="account?.reminder">{{account.reminder}}</small><ChevronRight/>
          </button>
        </template>
        <template v-else>
          <a href="/#start" @click="setExpanded(false)"><Plus/>Создать цель<ChevronRight/></a>
          <a href="/#login" @click="setExpanded(false)"><UserRound/>Войти<ChevronRight/></a>
          <a href="/#demo" @click="setExpanded(false)"><BookOpen/>Попробовать на примере<ChevronRight/></a>
        </template>
        <button role="switch" :aria-checked="dark" @click="toggleTheme">
          <Moon/>Тёмная тема<span class="switch"></span>
        </button>
        <a v-if="page!=='help'" href="/help/" :target="page==='start' ? '_blank' : undefined" rel="noopener" @click="setExpanded(false)">
          <CircleHelp/>О методике<ChevronRight/>
        </a>
        <button v-else @click="returnToTop"><ArrowUp/>В начало статьи</button>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.backdrop {position:fixed;inset:0;z-index:2;background:#06142436}
nav {
  position:fixed; inset:auto 0 var(--nav-bottom); margin:auto; z-index:3;
  width:min(516px,calc(100% - 2 * var(--gutter,16px))); height:var(--nav-height);
  display:grid; grid-template-columns:1.2fr 1.2fr 1fr .9fr; gap:4px; padding:6px;
  border-radius:24px;
}
nav,.extras {
  background:var(--paper); border:1px solid var(--line);
  box-shadow:0 6px 24px #121e3217,0 2px 6px #121e3208;
}
.more-tab {display:flex}
.tab {
  width:100%; gap:9px; font-size:14px; font-weight:700; border-radius:18px;
  color:color-mix(in srgb,var(--ink) 35%,var(--muted));
}
.tab svg {width:21px;height:21px}
@media (hover:hover) {
  .tab:hover,.extras :is(button,a):hover {background:var(--soft);color:var(--ink)}
}
nav:not(.expanded) .tab[aria-current],.tab[aria-expanded=true] {
  background:color-mix(in srgb,var(--accent) 10%,var(--paper));
  color:color-mix(in srgb,var(--accent) 85%,var(--ink));
}
nav:not(.expanded) .tab[aria-current] svg,.tab[aria-expanded=true] svg {stroke-width:2.2}
.extras {
  position:absolute; bottom:calc(100% + 10px); right:0; width:min(100%,300px);
  max-height:calc(100dvh - var(--nav-space) - 16px); overflow:auto;
  padding:7px; border-radius:21px;
}
.extras :is(button,a) {
  width:100%; min-height:50px; border-radius:14px; padding:12px;
  color:var(--ink); font-size:15px; gap:13px; text-align:left; justify-content:flex-start;
}
.extras svg {width:20px;height:20px}
.extras svg:last-child {width:17px;color:var(--muted);margin-left:auto}
.extras small {display:block;font-weight:550;color:var(--muted);overflow-wrap:anywhere}
.extras button>small {margin-left:auto;color:var(--accent)}
.extras button>small+svg {margin-left:0}
.switch {width:38px;border-radius:20px;padding:3px;background:var(--muted);margin-left:auto}
.switch::before {content:'';display:block;width:17px;height:17px;border-radius:50%;background:white}
[aria-checked=true] .switch {background:var(--red)}
[aria-checked=true] .switch::before {margin-left:auto}
@media (max-width:735px) {
  nav {grid-template-columns:repeat(4,1fr);gap:2px;padding:5px;border-radius:23px}
  .tab {flex-direction:column;gap:3px;font-size:12px}
  .tab svg {width:22px;height:22px}
}
@media (max-width:540px) {
  .extras {width:100%}
}
</style>
