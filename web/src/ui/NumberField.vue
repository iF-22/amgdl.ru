<script setup>
import { numberOptions, numberText } from '../format'
import { ref, watch } from 'vue'
import { FieldRoot, FieldLabel, NumberFieldRoot, NumberFieldInput } from 'reka-ui'

defineOptions({inheritAttrs:false})
const props = defineProps({label:String, required:Boolean, disabled:Boolean, min:{type:Number,default:0}, max:Number})
const number = defineModel()
const input = ref()
const asNumber = value=>value === '' ? null : value ?? null
const displayed = ref(asNumber(number.value))

// Do not let formatting erase the comma or trailing zeros during an edit.
// The form still receives the live numeric value for totals and validation.
let preview = number.value
watch(number, value=>{
  if (value !== preview) {
    preview = value
    displayed.value = asNumber(value)
    input.value?.$el.setCustomValidity('')
  }
})

function update(value, text) {
  // Reka also emits on blur while an Escape dismissal unmounts the field.
  if (!input.value) return
  if (!text || text===numberText(value)) displayed.value = value ?? null
  preview = value ?? ''
  number.value = preview
  const message = value < props.min ? 'Минимум — '+props.min.toLocaleString('ru-RU')
    : value > props.max ? 'Максимум — '+props.max.toLocaleString('ru-RU') : ''
  input.value.$el.setCustomValidity(message)
}
function edit(event) {
  const raw = event.target.value.replace(/\s/g,'').replace(',','.')
  const value = Number(raw)
  if (!raw || Number.isFinite(value)) update(raw ? value : undefined,event.target.value)
  else event.target.setCustomValidity('Введите число.')
}
// Some decimal keyboards and the numeric keypad send a dot in a Russian locale.
function decimal(event) {
  if (!event.cancelable || !event.data?.includes('.') || event.isComposing) return
  const el = event.target
  const text = event.data.replaceAll('.',',')
  const next = el.value.slice(0,el.selectionStart)+text+el.value.slice(el.selectionEnd)
  event.preventDefault()
  if (!/^-?\d*,\d*$/.test(next)) return
  el.setRangeText(text,el.selectionStart,el.selectionEnd,'end')
  el.dispatchEvent(new Event('input',{bubbles:true}))
}
</script>

<template>
  <FieldRoot class="field" :required="required" :disabled="disabled">
    <FieldLabel>{{label}}<slot/></FieldLabel>
    <NumberFieldRoot :model-value="displayed" @update:model-value="update" :min="min" :max="max"
      locale="ru-RU" :format-options="numberOptions" :step-snapping="false" disable-wheel-change allow-invalid>
      <NumberFieldInput ref="input" v-bind="$attrs" :required="required"
        @beforeinput.capture="decimal" @input="edit"/>
    </NumberFieldRoot>
  </FieldRoot>
</template>
