<script setup>
import { DialogTitle } from 'reka-ui'
import PlanForm from './ui/PlanForm.vue'
import NumberField from './ui/NumberField.vue'
import { formatDay } from './plan'
import { quantity } from './format'

defineProps({saving:Boolean})
const draft = defineModel({type:Object,required:true})
defineEmits(['save'])
</script>

<template>
  <PlanForm @submit="$emit('save')">
    <DialogTitle>{{draft.title}}</DialogTitle>
    <p>{{formatDay(draft.key)}} · План на день — {{quantity(draft.target,draft.unit)}}</p>
    <NumberField :label="'Всего за день, '+draft.unit" data-initial-focus required :max="1000000"
      v-model="draft.actual" @focus="$event.target.select()"/>
    <p aria-live="polite">{{draft.actual >= draft.target ? 'Действие перейдёт в «Сделано».' : 'Сохраним частичный результат.'}}</p>
    <button class="primary" :disabled="saving">Сохранить</button>
  </PlanForm>
</template>
