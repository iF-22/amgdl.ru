<script setup>
import { onUnmounted, ref } from 'vue'
import { FieldRoot, FieldLabel, SelectRoot, SelectTrigger, SelectValue, SelectIcon, SelectPortal,
  SelectContent, SelectViewport, SelectItem, SelectItemText, SelectItemIndicator } from 'reka-ui'
import { Check, ChevronDown } from 'lucide-vue-next'

defineProps({label:String, options:Array, disabled:Boolean})
const selected = defineModel({required:true})
// The keyboard can close while Select opens. Keep the options above the
// bottom edge instead of flipping between sides of the moving trigger.
const view = window.visualViewport
const media = matchMedia('(max-width:735px), (any-pointer:coarse)')
const mobile = ref(media.matches)
const syncLayout = ()=>{ mobile.value = media.matches }
media.addEventListener('change',syncLayout)
onUnmounted(()=>media.removeEventListener('change',syncLayout))
const anchor = {
  getBoundingClientRect: ()=>view
    ? new DOMRect(view.offsetLeft,view.offsetTop+view.height,view.width,0)
    : new DOMRect(0,innerHeight,innerWidth,0)
}
</script>

<template>
  <FieldRoot class="field" :disabled="disabled">
    <FieldLabel>{{label}}</FieldLabel>
    <SelectRoot v-model="selected" :disabled="disabled">
      <SelectTrigger class="control">
        <slot/><SelectValue class="selection"/><SelectIcon as-child><ChevronDown :size="16"/></SelectIcon>
      </SelectTrigger>
      <SelectPortal>
        <SelectContent position="popper" :reference="mobile?anchor:undefined" :align="mobile?'center':'start'" :side-flip="!mobile"
          :side="mobile?'top':'bottom'" :side-offset="mobile?12:5" :collision-padding="10" class="choices" :class="{touch:mobile}" :aria-label="label">
          <div v-if="mobile" aria-hidden="true" class="caption">{{label}}</div>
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

:global(.choices.touch){
  --inset:max(0px,env(safe-area-inset-bottom) - 12px);
  margin-bottom:var(--inset);max-height:min(350px,var(--reka-select-content-available-height) - var(--inset));
  width:min(372px,calc(100vw - 32px));padding:10px;border-radius:20px;
  box-shadow:var(--shadow-menu),0 0 0 150vmax var(--overlay);
}
.caption{padding:6px 12px 12px;font-size:var(--subtitle);font-weight:750}
.option{display:flex;align-items:center;justify-content:space-between;gap:var(--gap-md);padding:11px 12px;min-height:44px;cursor:pointer;border-radius:var(--radius);font-weight:650;overflow-wrap:anywhere;outline:none}
.option span{display:flex;min-width:0}
.option[data-highlighted]{background:var(--soft);outline:2px solid var(--muted);outline-offset:-2px}
.option[aria-selected=true]{color:var(--accent);background:var(--tint)}
</style>
