<script setup>
import { Sun, Target, ChartNoAxesColumn } from 'lucide-vue-next'
import { sections } from './navigation'

defineProps({ page: String })
defineEmits(['reselect'])
const icons = { day: Sun, goals: Target, results: ChartNoAxesColumn }
</script>

<template>
  <nav aria-label="Основное меню">
    <a v-for="(icon, id) in icons" :key="id" :href="'/#'+id"
      :aria-current="page===id ? 'page' : undefined"
      @click.exact="id===page && $emit('reselect', id)">
      <component :is="icon" :size="19"/>{{sections[id]}}
    </a>
  </nav>
</template>
