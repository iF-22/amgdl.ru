<script setup>
import { computed } from 'vue'
const effort = defineModel()
const props = defineProps({ entries: Object, unit:String, required:Boolean })
const recorded = computed(()=>Object.keys(props.entries || {}).length > 0)
function changeMode(event) {
  effort.value = event.target.checked ? {amount:'',unit:props.unit||''} : null
}
</script>
<template>
  <div class="effort-fields">
    <label v-if="!required" class="mode"><input type="checkbox" :checked="!!effort" :disabled="recorded" @change="changeMode">{{unit?'Прибавлять к цели':'Записывать количество'}}</label>
    <div v-if="effort" class="fields">
      <label>План на день{{unit?' · '+unit:''}}<input type="number" step="any" min="0.001" max="1000000" required placeholder="15" v-model.number="effort.amount"></label>
      <label v-if="!unit">Единица<input required placeholder="страниц" pattern=".*\S.*" v-model.trim="effort.unit" maxlength="16" :readonly="recorded"></label>
    </div>
    <small v-if="recorded && !unit">Единица закреплена, чтобы сохранить историю измерений.</small>
  </div>
</template>
<style scoped>
.effort-fields {display:grid;gap:12px}
.mode {display:flex;align-items:center;gap:8px;cursor:pointer}
.mode input {width:17px;height:17px;accent-color:var(--red);margin:0}
label {display:grid;gap:5px;font-weight:650;font-size:14px}
input {padding:10px 12px}
small {color:var(--muted)}
</style>
