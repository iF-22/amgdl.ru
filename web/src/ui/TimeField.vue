<script setup>
import { computed } from 'vue'
import { TimeFieldRoot, TimeFieldInput } from 'reka-ui'
import { parseTime } from '@internationalized/date'
import { Clock3, X } from 'lucide-vue-next'

defineProps({ label:{type:String,default:'Время'}, required:Boolean })
const time = defineModel({type:String})
const value = computed(()=>time.value ? parseTime(time.value) : null)
</script>
<template>
  <div class="field">
    <span>{{label}}</span>
    <div class="control time-control">
      <Clock3 :size="17"/>
      <TimeFieldRoot :model-value="value" @update:model-value="time=$event?.toString().slice(0,5) || ''"
        locale="ru-RU" :hour-cycle="24" granularity="minute" :required="required" :aria-label="label" v-slot="{segments}">
        <TimeFieldInput v-for="segment in segments" :key="segment.part" :part="segment.part" as="span">{{segment.value}}</TimeFieldInput>
      </TimeFieldRoot>
      <button v-if="time && !required" type="button" aria-label="Убрать время" @click="time=''"><X :size="16"/></button>
    </div>
  </div>
</template>
<style scoped>
.time-control{font-variant-numeric:tabular-nums;gap:6px}
.time-control span{display:inline-block;padding:4px 1px;border-radius:4px}
.time-control span:focus{background:var(--tint);color:var(--accent);outline:0}
.time-control button{margin-left:auto;min-width:24px;min-height:36px}
</style>
