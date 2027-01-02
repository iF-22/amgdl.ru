<script setup>
import TextField from './ui/TextField.vue'
import EffortFields from './EffortFields.vue'
import TimeField from './ui/TimeField.vue'
import DayPicker from './ui/DayPicker.vue'
import TaskReminder from './TaskReminder.vue'

defineProps({
  titleLabel:String, unit:String, requireEffort:Boolean,
  allowOnce:Boolean, from:Number, initialFocus:Boolean
})
const task = defineModel({type:Object,required:true})
</script>

<template>
  <div class="task-fields">
    <TextField v-if="titleLabel" multiline required name="intention" :label="titleLabel"
      :data-initial-focus="initialFocus || undefined" v-model="task.title" maxlength="130"
      placeholder="Например, после ужина прочитаю главу">
      <template #action><slot name="action"/></template>
    </TextField>
    <slot name="context"/>
    <EffortFields v-model="task.effort" :entries="task.entries" :unit="unit" :required="requireEffort"/>
    <slot name="hint"/>
    <div :class="{'schedule-fields':$slots.start}">
      <slot name="start"/>
      <TimeField v-model="task.time"/>
    </div>
    <TaskReminder :time="task.time" v-model="task.remind"/>
    <DayPicker v-model="task.days" :from="from" :allow-once="allowOnce"/>
  </div>
</template>

<style scoped>
.task-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space)}
.task-fields :deep(textarea){min-height:70px;height:70px}
</style>
