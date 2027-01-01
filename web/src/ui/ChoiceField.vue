<script setup>
import { computed, ref } from 'vue'
import { ListboxRoot, ListboxContent, ListboxItem, ListboxItemIndicator } from 'reka-ui'
import { Check, ChevronDown } from 'lucide-vue-next'
import Modal from './Modal.vue'

const props = defineProps({label:String, options:Array, disabled:Boolean})
const selected = defineModel({required:true})
const open = ref(false)
const choice = computed(()=>props.options.find(item=>item.id===selected.value))
</script>

<template>
  <div class="field">
    <span>{{label}}</span>
    <Modal v-model:open="open" :title="label" size="picker">
      <template #trigger>
        <button type="button" class="control" :disabled="disabled" :aria-label="label+', '+choice?.title">
          <slot/><span>{{choice?.title}}</span><ChevronDown :size="16"/>
        </button>
      </template>
      <ListboxRoot :model-value="selected" selection-behavior="replace" @update:model-value="selected=$event">
        <ListboxContent :aria-label="label">
          <ListboxItem v-for="item in options" :key="item.id" :value="item.id" class="option" @select="open=false">
            {{item.title}}<ListboxItemIndicator><Check :size="18"/></ListboxItemIndicator>
          </ListboxItem>
        </ListboxContent>
      </ListboxRoot>
    </Modal>
  </div>
</template>

<style scoped>
.control span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.option{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;cursor:pointer;border-radius:12px;font-weight:650}
.option span{display:flex}
.option[data-highlighted]{background:var(--soft)}
.option[aria-selected=true]{color:var(--accent);background:var(--tint)}
</style>
