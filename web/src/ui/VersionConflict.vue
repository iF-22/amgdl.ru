<script setup>
defineProps({title:String, busy:Boolean})
defineEmits(['resolve'])
</script>

<template>
  <section class="conflict" role="alert">
    <h3>{{title}}</h3>
    <p>Выберите, какую версию оставить. Вторая версия будет заменена.</p>
    <div>
      <button type="button" class="subtle" :disabled="busy" @click="$emit('resolve',false)">С другого устройства</button>
      <button type="button" class="subtle" :disabled="busy" @click="$emit('resolve',true)">Из этой вкладки</button>
    </div>
  </section>
</template>

<style scoped>
.conflict{padding:var(--space);border-radius:var(--radius-lg);background:var(--paper);border:1px solid var(--outline);margin-bottom:var(--space)}
p{font-size:var(--label);color:var(--muted);margin:var(--gap-xs) 0 var(--gap-md)}
div{display:flex;gap:var(--gap-sm);flex-wrap:wrap}
button{flex:1 0 auto}
</style>
