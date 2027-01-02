<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'
import { Label, TimeFieldRoot, TimeFieldInput, ListboxRoot, ListboxContent, ListboxItem, VisuallyHidden } from 'reka-ui'
import { parseTime } from '@internationalized/date'
import { Clock3, X, Check } from 'lucide-vue-next'
import Modal from './Modal.vue'
import FormNotice from './FormNotice.vue'

const props = defineProps({label:{type:String,default:'Время'}, required:Boolean, disabled:Boolean})
const time = defineModel({type:String})
const value = computed(()=>time.value ? parseTime(time.value) : null)
const open = ref(false)
const id = useId()
const issue = ref('')
const control = ref()
const reset = ref(0)
const draft = ref([])
const columns = [{name:'Часы',count:24},{name:'Минуты',count:60}]
const digits = n=>String(n).padStart(2,'0')
const filled = segments=>segments.some(s=>s.part!=='literal' && /\d/.test(s.value))
watch(open, active=>{
  if (active) draft.value = [value.value?.hour ?? 9, value.value?.minute ?? 0]
})
function center({el}) {
  const item = el.querySelector('[aria-selected=true]')
  if (item) el.scrollTop = item.offsetTop - (el.clientHeight-item.offsetHeight)/2
}
function apply() {
  issue.value = ''
  time.value = draft.value.map(digits).join(':')
  open.value = false
}
function incomplete() {
  issue.value = 'Укажите часы и минуты или уберите время.'
  control.value.querySelector('[data-placeholder]')?.focus({preventScroll:true})
}
function paste(event) {
  if (props.disabled) return
  const match = /^(\d{1,2}):?(\d{2})$/.exec(event.clipboardData.getData('text').trim())
  if (match && +match[1]<24 && +match[2]<60) time.value = digits(match[1])+':'+match[2]
}
function focusHour() {
  if (props.disabled) return
  control.value.querySelector('[data-reka-time-field-segment=hour]').focus({preventScroll:true})
}
async function clear() {
  issue.value = ''
  time.value = ''
  // An incomplete Reka field has local segments even when the model is empty.
  reset.value++
  await nextTick()
  if (matchMedia('(pointer:coarse)').matches) control.value.querySelector('.clock').focus({preventScroll:true})
  else focusHour()
}
</script>

<template>
  <div class="field">
    <Label :for="id">{{label}}</Label>
    <div ref="control" class="control time-control" @click.self="focusHour">
      <Modal v-model:open="open" :title="label" size="picker">
        <template #trigger>
          <button type="button" class="clock" :id="id" :disabled="disabled" :aria-label="'Выбрать время'+(time?', '+time:'')" title="Выбрать время"><Clock3 :size="19"/></button>
        </template>
        <div class="time-lists">
          <div v-for="({name,count},index) in columns" :key="name" class="field">
            <span>{{name}}</span>
            <ListboxRoot v-model="draft[index]" selection-behavior="replace">
              <ListboxContent :aria-label="name" class="values" @vue:mounted="center">
                <ListboxItem v-for="n in count" :key="n" :value="n-1">{{digits(n-1)}}</ListboxItem>
              </ListboxContent>
            </ListboxRoot>
          </div>
        </div>
        <div class="actions">
          <button type="button" @click="open=false">Отмена</button>
          <button type="button" class="primary" @click="apply"><Check/>Готово</button>
        </div>
      </Modal>
      <TimeFieldRoot :key="reset" :disabled="disabled" :model-value="value" @update:model-value="time=$event?.toString().slice(0,5) || ''"
        locale="ru-RU" :hour-cycle="24" granularity="minute" :required="required" :aria-label="label" v-slot="{segments}"
        class="segments" @keydown="issue=''" @beforeinput="issue=''" @click.self="focusHour" @paste.prevent="paste">
        <TimeFieldInput v-for="s in segments" :key="s.part" :part="s.part" as="span">
          {{s.part==='literal'?s.value:/\d/.test(s.value)?digits(s.value):s.part==='hour'?'чч':'мм'}}
        </TimeFieldInput>
        <button v-if="!disabled && !required && filled(segments)" type="button" aria-label="Убрать время" @click="clear"><X :size="17"/></button>
        <template v-if="!disabled && !required && !time && filled(segments)">
          <VisuallyHidden as="input" required feature="fully-hidden" @invalid.prevent="incomplete"/>
          <FormNotice v-model="issue"/>
        </template>
      </TimeFieldRoot>
    </div>
  </div>
</template>

<style scoped>
.time-control{font-variant-numeric:tabular-nums;gap:0;padding:0 3px;cursor:text}
.time-control button{width:36px;height:40px;border-radius:10px;flex:none}
.time-control button:hover{background:var(--soft)}
.time-control .clock svg,.time-control button:hover svg{color:var(--accent)}
.segments{position:relative;flex:1;display:flex;align-items:center;gap:1px}
.segments button{margin-left:auto}
.segments span{display:grid;place-items:center;cursor:text}
.segments [data-reka-time-field-segment=literal]{pointer-events:none}
.segments [role=spinbutton]{width:34px;height:38px;border-radius:8px;caret-color:transparent;font-size:16px;font-weight:650}
.time-control:has(:disabled){background:var(--soft);color:var(--muted);cursor:default}
.segments [data-placeholder]{color:var(--muted);font-weight:500}
.segments [contenteditable=true]:hover{background:var(--soft)}
.segments span:focus{background:var(--tint);color:var(--accent);outline:0}
.time-lists{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;text-align:center}
.values{position:relative;height:228px;overflow-y:auto;overscroll-behavior:contain;border-radius:14px;background:var(--soft);padding:4px;font-size:18px;font-variant-numeric:tabular-nums}
.values [role=option]{border-radius:11px;cursor:pointer;line-height:44px}
.values [role=option]:hover{background:var(--paper)}
.values [role=option]:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
.values [aria-selected=true],.values [aria-selected=true]:hover{background:var(--red);color:white}
@media (max-height:460px) and (not (any-pointer:coarse)){.values{height:140px}}
</style>
