<script setup>
import { ref, useId, watch, onBeforeUnmount } from 'vue'
import FormNotice from './FormNotice.vue'

defineProps({hint:String})
const emit = defineEmits(['submit'])
const error = defineModel('error',{type:String,default:''})
const form = ref()
const id = useId()
let resetField, invalidField, stopChecking

function reset() {
  stopChecking?.()
  stopChecking = null
  resetField?.()
  invalidField = null
}
onBeforeUnmount(reset)

function edited(event) {
  if (!error.value || stopChecking) return
  const group = invalidField?.closest('.field, .time-control') ?? invalidField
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
  if (!field) return
  invalidField = field
  const original = field.getAttribute('aria-invalid')
  field.setAttribute('aria-invalid','true')
  field.setAttribute('aria-errormessage',id)
  resetField = ()=>{
    if (original===null) field.removeAttribute('aria-invalid')
    else field.setAttribute('aria-invalid',original)
    field.removeAttribute('aria-errormessage')
    resetField = undefined
  }
  field.focus()
}
watch(error, message=>{ if (!message) reset() })
</script>

<template>
  <form ref="form" @invalid.capture.prevent="invalid" @input="edited" @change="edited" @submit.prevent="emit('submit',report)">
    <slot name="heading"/>
    <div v-if="hint" class="form-guidance">
      <p class="hint" :class="{replaced:error}">{{hint}}</p>
      <FormNotice :id="id" v-model="error"/>
    </div>
    <slot/>
    <FormNotice v-if="!hint" :id="id" v-model="error"/>
  </form>
</template>
