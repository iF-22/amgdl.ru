<script setup>
import { frequencies } from './measurement'
import OptionGroup from './ui/OptionGroup.vue'

const frequency = defineModel({type:String,required:true})
const options = Object.entries(frequencies).map(([id,title])=>({id,title}))
</script>

<template>
  <div class="field">
    <span>Частота проверок</span>
    <OptionGroup v-model="frequency" label="Частота проверок" :options="options"/>
  </div>
</template>
