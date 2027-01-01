<script setup>
import { ref, useId } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { icons } from '../plan'
import Modal from './Modal.vue'

defineProps({label:String})
const goal = defineModel({required:true})
const open = ref(false)
const id = useId()
const names = ['Горы','Языки','Книга','Росток','Здоровье','Работа','Творчество','Финансы']
</script>

<template>
  <div class="field">
    <label :for="id">{{label}}</label>
    <div class="name-row">
      <Modal v-model:open="open" title="Значок цели" size="picker">
        <template #trigger>
          <button type="button" class="icon-choice" :aria-label="'Выбрать значок. Сейчас — '+names[goal.icon]">
            <component :is="icons[goal.icon]" :size="20"/><ChevronDown :size="14"/>
          </button>
        </template>
        <div class="symbols">
          <button v-for="(icon,i) in icons" :key="i" type="button" :class="'color'+i" :aria-label="names[i]"
            :aria-pressed="goal.icon===i" @click="goal.icon=i;open=false"><component :is="icon"/></button>
        </div>
      </Modal>
      <input :id="id" required maxlength="70" v-model.trim="goal.title" placeholder="Прочитать книгу">
    </div>
  </div>
</template>
<style scoped>
.name-row{display:flex;gap:10px}
.icon-choice{background:var(--tint);color:var(--accent);padding:0 10px;gap:6px;border-radius:12px}
.symbols{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:2px}
.symbols button{height:54px;color:var(--color);border-radius:14px;background:color-mix(in srgb,var(--color) 10%,var(--paper))}
.symbols button[aria-pressed=true],.symbols button:hover{box-shadow:inset 0 0 0 2px currentColor}
</style>
