<script setup>
import { computed, inject } from 'vue'
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { intervalLabel } from './notifications'

const account = inject('notificationAccount')
const remind = defineModel({type:Boolean})
const props = defineProps({time:String, disabled:Boolean})
const active = computed(()=>!!props.time && !!account.value?.settings?.actions)
</script>

<template>
  <SwitchRoot v-if="account" class="switch-row task-reminder" :disabled="disabled || !active"
    :model-value="active && remind!==false" @update:model-value="remind=$event">
    <span>Напоминать {{active ? intervalLabel(account.settings.minutes) : ''}}
      <small v-if="!time">Укажите время действия</small>
      <small v-else-if="!active">Включите в «Ещё → Уведомления»</small>
      <small v-else-if="!account.enabled">На этом устройстве уведомления выключены</small>
    </span>
    <span class="switch"><SwitchThumb/></span>
  </SwitchRoot>
</template>

<style scoped>
.task-reminder{width:100%;min-height:44px}
.task-reminder:disabled{opacity:1;color:var(--muted)}
.task-reminder:disabled .switch{opacity:.55}
small{display:block;color:var(--muted);font-size:13px;font-weight:500}
</style>
