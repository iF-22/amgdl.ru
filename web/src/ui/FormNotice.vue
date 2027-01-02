<script setup>
import { X } from 'lucide-vue-next'
const message = defineModel({type:String})
</script>

<template>
  <div v-if="message" role="alert" class="form-notice">
    {{message}}
    <button class="icon" type="button" aria-label="Скрыть сообщение" @click="message=''"><X/></button>
  </div>
</template>

<style scoped>
/* Keep errors in the dialog's focus scope without inserting rows into the form. */
.form-notice{
  position:fixed;inset:max(12px,env(safe-area-inset-top)) 12px auto;z-index:5;
  margin:auto;max-width:440px;display:flex;align-items:center;justify-content:space-between;
  padding:8px 8px 8px 16px;gap:8px;border-radius:14px;background:var(--ink);color:var(--paper);
  box-shadow:0 6px 24px #121e322b;font-size:14px;font-weight:600;overflow-wrap:anywhere;
}
.icon:hover{background:transparent;color:inherit}
</style>
