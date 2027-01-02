<script setup>
import Modal from './Modal.vue'
import FormNotice from './FormNotice.vue'

defineProps({title:{type:String,required:true}, action:{type:String,required:true}, busy:Boolean})
const open = defineModel('open',{type:Boolean,required:true})
const error = defineModel('error',{type:String,default:''})
defineEmits(['confirm'])
</script>

<template>
  <Modal v-model:open="open" size="confirm" :title="title" :locked="busy">
    <template v-if="$slots.trigger" #trigger><slot name="trigger"/></template>
    <slot/>
    <FormNotice v-model="error"/>
    <div class="actions">
      <button type="button" class="quiet" :disabled="busy" @click="open=false">Отмена</button>
      <button type="button" class="destructive" :disabled="busy" @click="$emit('confirm')">{{action}}</button>
    </div>
  </Modal>
</template>
