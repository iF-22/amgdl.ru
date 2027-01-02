<script setup>
import { ref } from 'vue'
import { useTextareaCaret } from './textareaCaret'
import { FieldRoot, FieldLabel, FieldControl } from 'reka-ui'

defineOptions({inheritAttrs:false})
defineProps({label:String, multiline:Boolean, required:Boolean, disabled:Boolean, preserveSpaces:Boolean})
const text = defineModel({type:String})
const input = ref()
useTextareaCaret(input)
</script>

<template>
  <FieldRoot class="field" :required="required" :disabled="disabled">
    <div class="field-heading">
      <FieldLabel>{{label}}</FieldLabel>
      <slot name="action"/>
    </div>
    <div class="field-row">
      <slot/>
      <!-- Keep native composition, selection and Vue's trim-on-change behaviour. -->
      <FieldControl as-child v-bind="$attrs">
        <textarea ref="input" v-if="multiline && preserveSpaces" v-model="text"></textarea>
        <textarea ref="input" v-else-if="multiline" v-model.trim="text"></textarea>
        <input v-else v-model.trim="text">
      </FieldControl>
    </div>
  </FieldRoot>
</template>
