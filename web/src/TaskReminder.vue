<script setup>
import { computed, inject } from 'vue'
import SwitchField from './ui/SwitchField.vue'
import { intervalLabel } from './notifications'

const account = inject('notificationAccount')
const remind = defineModel({type:Boolean})
const props = defineProps({time:String, disabled:Boolean})
const active = computed(()=>!!props.time && !!account.value?.settings?.actions)
</script>

<template>
  <SwitchField v-if="account" :disabled="disabled || !active"
    :model-value="active && remind!==false" @update:model-value="remind=$event">
    <span>Напоминать {{active ? intervalLabel(account.settings.minutes) : ''}}
      <small v-if="!time">Укажите время действия</small>
      <small v-else-if="!active">Включите в «Ещё → Уведомления»</small>
      <small v-else-if="!account.enabled && remind!==false">Для аккаунта включено. На этом устройстве доставка отключена.</small>
    </span>
  </SwitchField>
</template>

<style scoped>
small{display:block;color:var(--muted);font-size:var(--caption);font-weight:500}
</style>
