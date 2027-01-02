<script setup>
import { computed } from 'vue'
import SwitchField from './ui/SwitchField.vue'
import TextField from './ui/TextField.vue'
import NumberField from './ui/NumberField.vue'

const effort = defineModel()
const props = defineProps({ entries: Object, unit:String, required:Boolean, disabled:Boolean })
const recorded = computed(()=>Object.keys(props.entries || {}).length > 0)
function changeMode(enabled) {
  effort.value = enabled ? {amount:'',unit:props.unit||''} : null
}
</script>
<template>
  <div class="effort-fields">
    <SwitchField :model-value="!!effort" :disabled="disabled || required || recorded" @update:model-value="changeMode">
      {{unit?'Прибавлять к цели':'Записывать количество'}}
    </SwitchField>
    <div class="fields">
      <NumberField :label="'План на день'+(unit?' · '+unit:'')" :min="0.001" :max="1000000"
        :disabled="disabled || !effort" :required="!!effort" :placeholder="effort?'15':'—'"
        :model-value="effort?.amount" @update:model-value="effort.amount=$event"/>
      <TextField v-if="!unit" label="Единица" :required="!!effort" :disabled="disabled || !effort" :placeholder="effort?'страниц':'—'"
        pattern=".*\S.*" :model-value="effort?.unit" @update:model-value="effort.unit=$event" maxlength="16" :readonly="recorded"/>
    </div>
    <small v-if="recorded && !unit">Единица закреплена, чтобы сохранить историю измерений.</small>
  </div>
</template>
<style scoped>
.effort-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
small{color:var(--muted);font-size:var(--caption)}
</style>
