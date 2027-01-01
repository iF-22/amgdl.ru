<script setup>
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
defineProps({week:Array, today:String, selected:String, title:String})
defineEmits(['shift','pick'])
</script>

<template>
  <section class="panel calendar">
    <div class="panel-title">
      <h2>{{title}}</h2>
      <div class="arrows">
        <button class="icon" title="Предыдущая неделя" @click="$emit('shift',-1)"><ChevronLeft/></button>
        <button class="icon" title="Следующая неделя" @click="$emit('shift',1)"><ChevronRight/></button>
      </div>
    </div>
    <ToggleGroupRoot type="single" :model-value="selected" orientation="horizontal" class="week" aria-label="Дни недели">
      <ToggleGroupItem v-for="d in week" :key="d.key" :value="d.key" :aria-current="d.key===today?'date':undefined"
        @click="$emit('pick',d.key,$event.currentTarget)" :title="d.label" :aria-label="d.name+' '+d.label">
        {{d.name}}<span :style="{'--angle':d.progress+'%'}"><b>{{d.day}}</b></span>
      </ToggleGroupItem>
    </ToggleGroupRoot>
  </section>
</template>
