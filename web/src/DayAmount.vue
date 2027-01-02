<script setup>
import { Check, ChartNoAxesColumn } from 'lucide-vue-next'
import { progressText } from './format'

defineProps({title:String,effort:{type:Object,required:true},disabled:Boolean})
</script>

<template>
  <button type="button" class="amount" :disabled="disabled" aria-haspopup="dialog"
    :aria-description="'Записать количество за день — '+title">
    <span aria-hidden="true" class="meter" :style="{'--fill':Math.min(100,effort.actual/effort.target*100)+'%'}">
      <span><Check v-if="effort.actual>=effort.target" :size="14"/><ChartNoAxesColumn v-else :size="13"/></span>
    </span>
    <span>За день · {{progressText(effort)}}</span>
  </button>
</template>
