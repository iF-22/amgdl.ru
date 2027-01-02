<script setup>
import { RadioGroupRoot, RadioGroupItem } from 'reka-ui'

defineProps({label:{type:String,required:true}, options:{type:Array,required:true}, disabled:Boolean})
const selected = defineModel({required:true})
</script>

<template>
  <RadioGroupRoot v-model="selected" :aria-label="label" :disabled="disabled" class="option-group" :class="{three:options.length===3}">
    <RadioGroupItem v-for="item in options" :key="item.id" class="choice" :value="item.id" :disabled="item.disabled">
      <component v-if="item.icon" :is="item.icon" :size="17" aria-hidden="true"/>
      {{item.title}}
    </RadioGroupItem>
  </RadioGroupRoot>
</template>

<style scoped>
.option-group{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap-sm);container-type:inline-size}
.option-group.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.choice{min-height:var(--control-height);padding:8px;font-size:var(--label);line-height:1.35;overflow-wrap:anywhere}
@container(max-width:410px) {
  .choice{font-size:var(--caption);gap:var(--gap-xs);padding:7px 4px}
  .choice svg{display:none}
}
</style>
