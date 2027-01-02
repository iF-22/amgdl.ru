<script setup>
import { ref } from 'vue'
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
import { ChevronDown } from 'lucide-vue-next'
import { icons } from '../plan'
import Modal from './Modal.vue'
import TextField from './TextField.vue'

defineProps({label:String})
const goal = defineModel({required:true})
const open = ref(false)
const names = ['Горы','Языки','Книга','Росток','Здоровье','Работа','Творчество','Финансы']
</script>

<template>
  <TextField :label="label" required maxlength="70" v-model="goal.title" placeholder="Прочитать книгу">
    <Modal v-model:open="open" title="Значок цели" size="picker">
      <template #trigger>
        <button type="button" class="icon-choice" :aria-label="'Выбрать значок. Сейчас — '+names[goal.icon]">
          <component :is="icons[goal.icon]" :size="20"/><ChevronDown :size="14"/>
        </button>
      </template>
      <ToggleGroupRoot type="single" :model-value="goal.icon" @update:model-value="goal.icon=$event ?? goal.icon" class="symbols" aria-label="Значок цели">
        <ToggleGroupItem v-for="(icon,i) in icons" :key="i" :value="i" class="choice" :class="'color'+i" :aria-label="names[i]"
          @click="open=false"><component :is="icon"/></ToggleGroupItem>
      </ToggleGroupRoot>
    </Modal>
  </TextField>
</template>
<style scoped>
.icon-choice{background:var(--tint);color:var(--accent);padding:0 10px;gap:6px;border-radius:var(--radius)}
.symbols{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:2px}
.symbols button{height:54px}
.symbols button:not([aria-pressed=true]) svg{color:var(--color)}
</style>
