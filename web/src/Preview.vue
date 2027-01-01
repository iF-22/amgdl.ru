<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { RadioGroupRoot, RadioGroupItem } from 'reka-ui'
import { Monitor, Tablet, Smartphone } from 'lucide-vue-next'
import { sections } from './navigation'

const sizes = [
  ['390px', 'Телефон', Smartphone],
  ['820px', 'Планшет', Tablet],
  ['100%', 'Компьютер', Monitor]
]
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
      <RadioGroupRoot v-model="width" aria-label="Устройство" class="sizes">
        <RadioGroupItem v-for="[value,label,icon] in sizes" :key="value" :value="value">
          <component :is="icon" :size="16"/>{{label}}
        </RadioGroupItem>
      </RadioGroupRoot>
      <div class="links">
        <a v-for="(label,id) in sections" :key="id" :href="'/#'+id" target="planner">{{label}}</a>
        <a href="/help/" target="planner">О методике</a>
        <a href="/#demo" target="planner">Демо</a>
      </div>
    </nav>
    <iframe title="Амигдала" name="planner" src="/" :style="{width}"></iframe>
  </div>
</template>
<style scoped>
/* Keep the device frame above the floating input in the preview browser. */
.preview{display:flex;flex-direction:column;height:100dvh;background:var(--line);padding-bottom:max(72px,env(safe-area-inset-bottom))}
nav,.links,.sizes{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px}
nav{padding:9px;background:var(--paper);gap:8px 26px;font-size:14px}
.sizes{background:var(--soft);border-radius:15px;padding:4px}
button,a{padding:9px 13px;border-radius:12px}
button[aria-checked=true]{background:var(--paper);color:var(--accent);box-shadow:0 1px 5px #121e3218}
iframe{max-width:100%;min-height:0;margin:12px auto;flex:1;border:0;box-shadow:0 6px 24px #242b3717;background:var(--bg);border-radius:16px}
@media(max-width:540px){
  button,a{padding:7px 8px}
  button svg{display:none}
  iframe{margin:0 auto;border-radius:0}
  nav{font-size:13px}
}
</style>
