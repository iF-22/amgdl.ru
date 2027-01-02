<script setup>
import { ref, watch, computed } from 'vue'
import { Columns2, Moon, Sun, RotateCcw, Maximize2, Minimize2, Pencil, Link2 } from 'lucide-vue-next'
import { dateKey, icons, formatDay } from '../src/plan'
import { defaultCheck } from '../src/measurement'
import Editor from './Editor.vue'
import mark from '../public/mark.svg'
import rekaLogo from './reka.svg'

const variants = { reka: 'Reka UI', shad: 'shadcn-vue' }
const narrow = matchMedia('(max-width: 899px)')
const compact = ref(narrow.matches)
narrow.addEventListener('change', e => compact.value = e.matches)
const view = ref('both')
const visible = computed(() => compact.value && view.value === 'both' ? 'reka' : view.value)
const dark = ref(false)
watch(dark, value => document.documentElement.classList.toggle('dark', value))

const today = dateKey(new Date())
const due = (Number(today.slice(0,4)) + (today.slice(5) >= '11-01' ? 1 : 0)) + '-12-31'
const sample = {
  title: 'Прочитать 24 книги за год', icon: 2, baseline: 3, target: 24, unit: 'книг',
  mode: 'manual', frequency: 'week', due, firstCheck: defaultCheck(today, 'week', due)
}
const saved = ref({ ...sample })
const draft = ref({ ...sample })
const status = ref('edit')
const error = ref('')
function edit() {
  draft.value = { ...saved.value }
  status.value = 'edit'
  error.value = ''
}
function reset() {
  saved.value = { ...sample }
  edit()
}
function save() {
  const { title, unit, mode, target, baseline } = draft.value
  if (!title.trim() || !unit.trim()) {
    error.value = 'Введите название и единицу измерения.'
    return
  }
  if (mode === 'sum' && Number(target) <= Number(baseline)) {
    error.value = 'Цель должна быть больше начального значения.'
    return
  }
  saved.value = { ...draft.value, title: title.trim(), unit: unit.trim() }
  status.value = 'saved'
}
watch(draft, () => error.value = '', { deep: true })
</script>

<template>
  <header class="toolbar">
    <div class="brand"><img :src="mark" alt=""></div>
    <nav aria-label="Режим сравнения">
      <button v-if="!compact" :aria-pressed="visible==='both'" @click="view='both'"><Columns2 :size="16"/>Рядом</button>
      <button v-for="(label,id) in variants" :key="id" :aria-pressed="visible===id" @click="view=id">{{ label }}</button>
    </nav>
    <div class="tools">
      <button title="Сбросить пример" aria-label="Сбросить пример" @click="reset"><RotateCcw :size="18"/></button>
      <button :title="dark?'Светлая тема':'Тёмная тема'" :aria-label="dark?'Светлая тема':'Тёмная тема'" @click="dark=!dark"><component :is="dark?Sun:Moon" :size="19"/></button>
    </div>
  </header>
  <main>
    <div class="panes">
      <template v-for="(label,id) in variants" :key="id">
        <section v-if="visible==='both'||visible===id" :class="id" :aria-label="label">
          <div class="version">
            <img v-if="id==='reka'" :src="rekaLogo" alt="">
            <svg v-else width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M2 22 22 2M13 22l9-9"/></svg>
            {{ label }}
            <button v-if="!compact" :aria-label="visible==='both'?'Развернуть '+label:'Сравнить рядом'" @click="view=visible==='both'?id:'both'">
              <component :is="visible==='both'?Maximize2:Minimize2" :size="16"/>
            </button>
          </div>
          <Editor v-if="status==='edit'" :reka="id==='reka'" :today="today" v-model="draft" :error="error"
            @save="save" @cancel="status='closed'" @remove="status='removed'"/>
          <div v-else class="sheet summary" role="status">
            <template v-if="status!=='removed'">
              <component :is="icons[saved.icon]" :size="34"/>
              <h2>{{ saved.title }}</h2>
              <p>{{ saved.baseline }} → {{ saved.target }} {{ saved.unit }} · до {{ formatDay(saved.due) }}</p>
              <p v-if="status==='saved'">Изменения сохранены в примере</p>
              <button @click="edit"><Pencil :size="17"/>Изменить цель</button>
            </template>
            <template v-else>
              <h2>Цель удалена из примера</h2>
              <button @click="edit">Восстановить цель</button>
            </template>
          </div>
        </section>
      </template>
    </div>
    <p class="note"><Link2 :size="16"/>Общий черновик для двух версий. Ваши цели не изменятся.</p>
  </main>
</template>
