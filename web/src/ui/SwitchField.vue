<script setup>
import { SwitchRoot, SwitchThumb } from 'reka-ui'
defineProps({disabled:Boolean})
const checked = defineModel({type:Boolean,required:true})
</script>

<template>
  <SwitchRoot v-model="checked" :disabled="disabled" class="switch-row">
    <slot/>
    <span class="switch"><SwitchThumb/></span>
  </SwitchRoot>
</template>

<style scoped>
.switch-row{width:100%;justify-content:space-between;font-size:var(--label);min-height:44px;text-align:left}
.switch{display:flex;align-items:center;background:var(--soft);box-shadow:inset 0 0 0 1.5px var(--muted);border-radius:var(--radius-lg);width:40px;height:24px;padding:3px;flex-shrink:0;margin-left:auto}
.switch>span{display:block;width:18px;height:18px;border-radius:50%;background:var(--muted)}
[aria-checked=true] .switch{background:var(--tint);box-shadow:inset 0 0 0 1.5px var(--accent)}
[aria-checked=true] .switch>span{margin-left:auto;background:var(--accent)}
.switch-row:disabled{opacity:1;color:var(--muted)}
.switch-row:disabled .switch{opacity:.55}
@media(forced-colors:active){
  .switch{outline:1px solid ButtonText}
  .switch>span{forced-color-adjust:none;background:ButtonText}
}
</style>
