<script setup>
import { computed, ref, useId } from 'vue'
import { useMobileLayout } from './mobileLayout'
import Modal from './Modal.vue'
import { FieldRoot, FieldLabel, SelectRoot, SelectTrigger, SelectValue, SelectIcon, SelectPortal,
  SelectContent, SelectViewport, SelectItem, SelectItemText, SelectItemIndicator,
  ListboxRoot, ListboxContent, ListboxItem } from 'reka-ui'
import { Check, ChevronDown } from 'lucide-vue-next'

const props = defineProps({label:String, options:Array, disabled:Boolean})
const selected = defineModel({required:true})
const mobile = useMobileLayout()
const open = ref(false)
const id = useId()
const current = computed(()=>props.options.find(item=>item.id===selected.value))

function choose(item) {
  selected.value = item.id
  open.value = false
}
</script>

<template>
  <FieldRoot class="field" :disabled="disabled">
    <FieldLabel :for="mobile?id:undefined">{{label}}</FieldLabel>
    <Modal v-if="mobile" v-model:open="open" :title="label" size="picker choice-picker">
      <template #trigger>
        <button type="button" class="control" :id="id" role="combobox" :disabled="disabled"
          @keydown.down.up.prevent="$event.currentTarget.click()">
          <slot/><span class="selection">{{current?.title}}</span><ChevronDown :size="16"/>
        </button>
      </template>
      <ListboxRoot :model-value="selected" as-child>
        <ListboxContent :aria-label="label" class="option-list">
          <ListboxItem v-for="item in options" :key="item.id" class="option" :value="item.id"
            :data-initial-option="item===(current ?? options[0]) || undefined" @select.prevent="choose(item)">
            <span>{{item.title}}</span><Check v-if="item===current" :size="18" aria-hidden="true"/>
          </ListboxItem>
        </ListboxContent>
      </ListboxRoot>
    </Modal>
    <SelectRoot v-else v-model="selected" v-model:open="open" :disabled="disabled">
      <SelectTrigger class="control">
        <slot/><SelectValue class="selection"/><SelectIcon as-child><ChevronDown :size="16"/></SelectIcon>
      </SelectTrigger>
      <SelectPortal>
        <SelectContent position="popper" align="start" :side-offset="5" :collision-padding="10" class="choices" :aria-label="label">
          <SelectViewport>
            <SelectItem v-for="item in options" :key="item.id" :value="item.id" class="option">
              <SelectItemText>{{item.title}}</SelectItemText>
              <SelectItemIndicator><Check :size="18"/></SelectItemIndicator>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </FieldRoot>
</template>

<style scoped>
.selection{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:global(.choices){
  z-index:20;width:max(208px,var(--reka-select-trigger-width));max-width:var(--reka-select-content-available-width);
  max-height:min(350px,var(--reka-select-content-available-height));padding:5px;
  background:var(--paper);border:1px solid var(--line);border-radius:var(--radius-lg);box-shadow:var(--shadow-menu);
}

.option-list{overflow-y:auto;overscroll-behavior:contain}
.option{display:flex;align-items:center;justify-content:space-between;gap:var(--gap-md);padding:11px 12px;min-height:44px;cursor:pointer;border-radius:var(--radius);font-weight:650;overflow-wrap:anywhere;outline:none}
.option span{display:flex;min-width:0}
.option[data-highlighted]{background:var(--soft);outline:2px solid var(--muted);outline-offset:-2px}
.option[aria-selected=true]{color:var(--accent);background:var(--tint)}
@container dialog (max-height:93px){
  .option-list .option{min-height:min(44px,100cqh);padding-block:4px}
  .option-list .option span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
}
</style>
