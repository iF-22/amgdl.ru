<script setup>
import { ref, inject, useId, useSlots, nextTick, watch, onBeforeUnmount } from 'vue'
import { DialogClose, DialogTitle } from 'reka-ui'
import { X } from 'lucide-vue-next'
import { useMobileLayout } from './mobileLayout'
import { useFieldVisibility } from './fieldVisibility'
import FormNotice from './FormNotice.vue'

defineProps({hint:String, editorTitle:String})
const dialog = inject('planDialog',null)
const mobile = useMobileLayout()
const emit = defineEmits(['submit'])
const error = defineModel('error',{type:String,default:''})
const form = ref()
// Inside a dialog the viewport and scrolling belong to Modal.
const editor = !!dialog && !!useSlots().actions
if (dialog) {
  dialog.formMode.value = editor ? 'editor' : 'form'
  onBeforeUnmount(()=>{dialog.formMode.value = undefined})
} else useFieldVisibility(()=>form.value)
const id = useId()
let resetField, stopChecking
const invalidField = ref(null)

function reset() {
  stopChecking?.()
  stopChecking = null
  resetField?.()
  invalidField.value = null
}
onBeforeUnmount(reset)

function edited(event) {
  if (!error.value || stopChecking) return
  const group = invalidField.value?.closest('.field, .time-control') ?? invalidField.value
  if (!group || group.contains(event.target)) error.value=''
}

// Native constraints still block submission. Announce just the first issue,
// including for composite controls whose actual input is visually hidden.
function invalid({target}) {
  if (target!==form.value.querySelector('input:invalid,textarea:invalid')) return
  const time = target.closest('.time-control')
  if (time) {
    const message = target.hasAttribute('data-optional')
      ? 'Укажите часы и минуты или уберите время.' : 'Укажите часы и минуты.'
    return report(message, time.querySelector('[data-placeholder]') ?? target)
  }
  const label = target.closest('.field')?.querySelector('label')?.textContent.trim()
  const name = label ? 'поле «'+label+'»' : 'обязательное поле'
  if (target.validity.customError) report(target.validationMessage,target)
  else if (target.validity.patternMismatch) report('Введите текст в '+name+'.',target)
  else report('Заполните '+name+'.',target)
}

function report(message, field, recheck) {
  reset()
  error.value = message
  if (recheck) stopChecking = watch(recheck, next=>{ error.value=next || '' })
  if (typeof field==='string') field = form.value.querySelector(field)
  if (!field) {
    // Repeat submissions can report the same error after a manual scroll.
    // A watcher on the message alone would miss the second submission.
    if (editor && mobile.value) nextTick(()=>{
      const notice = form.value?.querySelector('.editor-intro [role=alert]')
      if (notice) notice.closest('.modal').scrollTop = 0
    })
    return
  }
  invalidField.value = field
  const original = field.getAttribute('aria-invalid')
  field.setAttribute('aria-invalid','true')
  field.setAttribute('aria-errormessage',id)
  resetField = ()=>{
    if (original===null) field.removeAttribute('aria-invalid')
    else field.setAttribute('aria-invalid',original)
    field.removeAttribute('aria-errormessage')
    resetField = undefined
  }
  field.focus({preventScroll:true})
}
watch(error, message=>{ if (!message) reset() })
</script>

<template>
  <form ref="form" @invalid.capture.prevent="invalid" @input="edited" @change="edited" @submit.prevent="emit('submit',report)">
    <template v-if="editor">
      <header data-form-start>
        <DialogClose v-if="!dialog?.locked" type="button" class="icon close" aria-label="Закрыть" title="Закрыть"><X/></DialogClose>
        <div class="editor-title">
          <slot name="heading"><DialogTitle>{{editorTitle}}</DialogTitle></slot>
        </div>
        <div v-if="mobile" class="item-actions"><slot name="actions"/></div>
        <FormNotice v-if="mobile && (!$slots.intro || invalidField)" :id="id" v-model="error"/>
      </header>
      <div class="item-fields">
        <div v-if="$slots.intro" class="form-guidance editor-intro">
          <div :class="{replaced:mobile && error && !invalidField}"><slot name="intro"/></div>
          <FormNotice v-if="mobile && !invalidField" :id="id" v-model="error"/>
        </div>
        <slot/>
        <div v-if="mobile && $slots.secondary" class="other-actions"><slot name="secondary"/></div>
      </div>
      <footer v-if="!mobile" data-form-end>
        <FormNotice :id="id" v-model="error"/>
        <div class="item-actions"><slot name="secondary"/><slot name="actions"/></div>
      </footer>
    </template>
    <template v-else>
      <slot name="heading"/>
      <div v-if="hint" class="form-guidance">
        <p class="hint" :class="{replaced:error}">{{hint}}</p>
        <FormNotice :id="id" v-model="error"/>
      </div>
      <slot/>
      <FormNotice v-if="!hint" :id="id" v-model="error"/>
    </template>
  </form>
</template>
