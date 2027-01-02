<script setup>
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import { weekdays } from '../plan'
defineProps({disabled:Boolean})
const days = defineModel({type:Array, required:true})
</script>
<template>
  <ToggleGroupRoot type="multiple" :disabled="disabled" v-model="days" class="weekdays" aria-label="Дни повторения">
    <ToggleGroupItem v-for="(day,i) in weekdays" :key="i" :value="i">{{day}}</ToggleGroupItem>
  </ToggleGroupRoot>
</template>
<style scoped>
.weekdays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:clamp(4px,1vw,8px)}
.weekdays button{min-height:42px;border-radius:11px;background:var(--soft);font-size:14px}
.weekdays button[aria-pressed=true]{background:var(--red);color:white}
</style>
