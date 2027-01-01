<script setup>
import { computed } from 'vue'
import { SwitchRoot, SwitchThumb } from 'reka-ui'
const effort = defineModel()
const props = defineProps({ entries: Object, unit:String, required:Boolean })
const recorded = computed(()=>Object.keys(props.entries || {}).length > 0)
function changeMode(enabled) {
  effort.value = enabled ? {amount:'',unit:props.unit||''} : null
}
</script>
<template>
  <div class="effort-fields">
    <SwitchRoot v-if="!required" class="switch-row" :model-value="!!effort" :disabled="recorded" @update:model-value="changeMode">
      {{unit?'Прибавлять к цели':'Записывать количество'}}
      <span class="switch"><SwitchThumb/></span>
    </SwitchRoot>
    <div v-if="effort" class="fields">
      <label>План на день{{unit?' · '+unit:''}}<input type="number" step="any" min="0.001" max="1000000" required placeholder="15" v-model.number="effort.amount"></label>
      <label v-if="!unit">Единица<input required placeholder="страниц" pattern=".*\S.*" v-model.trim="effort.unit" maxlength="16" :readonly="recorded"></label>
    </div>
    <small v-if="recorded && !unit">Единица закреплена, чтобы сохранить историю измерений.</small>
  </div>
</template>
<style scoped>
.effort-fields{display:grid;gap:12px}
small{color:var(--muted);font-size:13px}
</style>
