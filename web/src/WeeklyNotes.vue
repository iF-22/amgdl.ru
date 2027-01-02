<script setup>
import PlanForm from './ui/PlanForm.vue'
import TextField from './ui/TextField.vue'

defineProps({saving:Boolean})
defineEmits(['save'])
const draft = defineModel({type:Object,required:true})
</script>

<template>
  <PlanForm class="review-notes" editor-title="Заметки недели" @submit="$emit('save')">
    <TextField multiline preserve-spaces label="Что получилось и что помешало?" data-initial-focus maxlength="1000" v-model="draft.result"/>
    <TextField multiline preserve-spaces label="Что изменить на следующей неделе?" maxlength="1000" v-model="draft.adjust"/>
    <template #actions><button class="primary" :disabled="saving">Сохранить</button></template>
  </PlanForm>
</template>
