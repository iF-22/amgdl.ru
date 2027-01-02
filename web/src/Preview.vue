<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import OptionGroup from './ui/OptionGroup.vue'
import { Monitor, Tablet, Smartphone } from 'lucide-vue-next'
import { sections } from './navigation'

const sizes = [
  ['390px', 'Телефон', Smartphone],
  ['820px', 'Планшет', Tablet],
  ['100%', 'Компьютер', Monitor]
].map(([id,title,icon])=>({id,title,icon}))
const width = ref('390px')
function theme() {
  document.documentElement.dataset.theme = localStorage.theme || (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')
}
onMounted(()=>{
  theme()
  window.addEventListener('storage',theme)
})
onUnmounted(()=>window.removeEventListener('storage',theme))
</script>
<template>
  <div class="preview">
    <nav>
      <OptionGroup v-model="width" label="Устройство" class="sizes" :options="sizes"/>
      <div class="links">
        <a v-for="(label,id) in sections" :key="id" :href="'/#'+id" target="planner">{{label}}</a>
        <a href="/help/" target="planner">О методике</a>
        <a href="/#demo" target="planner">Демо</a>
        <a href="/design.html" target="planner">Дизайн-система</a>
      </div>
    </nav>
    <iframe title="Личные цели" name="planner" src="/" :style="{width}"></iframe>
  </div>
</template>
<style scoped>
/* Keep the device frame above the floating input in the preview browser. */
.preview{display:flex;flex-direction:column;height:100dvh;background:var(--line);padding-bottom:max(72px,env(safe-area-inset-bottom))}
nav,.links{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:var(--gap-xs)}
nav{padding:9px;background:var(--paper);gap:var(--gap-sm) 26px;font-size:var(--label)}
.sizes{width:min(100%,430px)}
a{padding:9px 13px;border-radius:var(--radius)}
iframe{max-width:100%;min-height:0;margin:12px auto;flex:1;border:0;box-shadow:0 6px 24px #242b3717;background:var(--bg);border-radius:var(--radius-lg)}
@media(max-width:540px){
  a{padding:7px 8px}
  iframe{margin:0 auto;border-radius:0}
  nav{font-size:var(--caption)}
}
</style>
