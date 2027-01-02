<script setup>
import { ref, watch } from 'vue'
import { Pause, Play, RotateCcw } from 'lucide-vue-next'
import NightScene from '../src/ui/NightScene.vue'
import OptionGroup from '../src/ui/OptionGroup.vue'
import { motionAllowed } from '../src/ui/sceneTilt'
import { sceneProgram } from '../src/ui/sceneProgram'
import fragment from './snow.frag?raw'

const sizes = [{id:'detail',title:'Крупно'}, {id:'header',title:'В шапке'}]
const mode = ref('detail')
const canvas = ref()
const playing = ref(motionAllowed.value)
const unavailable = ref(false)
watch(motionAllowed, allowed=>{ if (!allowed) playing.value = false })

let time = 0
function restart() {
  time = 0
  playing.value = true
}

watch(canvas, (surface, _, cleanup)=>{
  if (!surface) return
  const gl = surface.getContext('webgl2', {antialias:false, depth:false, powerPreference:'low-power'})
  let program, seconds, last, frame
  function draw() {
    gl.uniform1f(seconds,time)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  function tick(now) {
    frame = requestAnimationFrame(tick)
    if (last != null && now-last < 1000/60-1) return
    if (last != null) time += Math.min(.1,(now-last)/1000)
    last = now
    draw()
  }
  function update() {
    cancelAnimationFrame(frame)
    last = null
    if (playing.value && !document.hidden && program && !gl.isContextLost()) frame = requestAnimationFrame(tick)
  }
  function lost(event) {
    event.preventDefault()
    cancelAnimationFrame(frame)
  }
  function restore() {
    try {
      program = gl && sceneProgram(gl, fragment)
    } catch (error) {
      console.warn(error)
      program = null
    }
    unavailable.value = !program
    if (!program) return
    seconds = gl.getUniformLocation(program, 'seconds')
    draw()
    update()
  }
  restore()
  const stop = watch(playing,update)
  document.addEventListener('visibilitychange',update)
  surface.addEventListener('webglcontextlost',lost)
  surface.addEventListener('webglcontextrestored',restore)
  cleanup(()=>{
    stop()
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange',update)
    surface.removeEventListener('webglcontextlost',lost)
    surface.removeEventListener('webglcontextrestored',restore)
    if (program) gl.deleteProgram(program)
  })
})
</script>

<template>
  <main class="shell" aria-label="Снег над Фудзи">
    <section class="hero compact plan-hero" :class="{detail:mode==='detail'}">
      <NightScene>
        <canvas ref="canvas" class="snow" width="520" height="220"/>
      </NightScene>
      <h1 v-if="mode==='header'">Мой день</h1>
    </section>
    <div class="controls">
      <OptionGroup v-model="mode" label="Масштаб" :options="sizes"/>
      <button class="icon" :disabled="unavailable" :aria-label="playing?'Пауза':'Воспроизвести'" @click="playing=!playing">
        <component :is="playing?Pause:Play"/>
      </button>
      <button class="icon" :disabled="unavailable" aria-label="Сначала" @click="restart"><RotateCcw/></button>
    </div>
    <p v-if="unavailable" role="status">Для анимации нужен WebGL 2.</p>
  </main>
</template>

<style scoped>
main{min-height:100svh;display:flex;flex-direction:column;justify-content:center;gap:var(--gap-xl);padding-block:var(--gap-xl);text-align:center}
.controls{display:flex;align-items:center;justify-content:center;gap:var(--gap-sm)}
.option-group{width:min(230px,100%);min-width:0}
.detail{height:min(max(280px,53vw),68svh,610px)}
.detail::after{content:none}
.detail.plan-hero :deep(.night-scene .painting){
  --width:max(100cqw,100cqh * 2170 / 725);
  left:calc((100cqw - var(--width)) * .76);top:calc((100cqh - var(--width) * 725 / 2170) * .44);
  mask-image:none;
}
/* Draw only the patch of sky around the ridge, in the painting's own coordinates. */
canvas.snow{
  position:absolute;left:calc(100% * 1260 / 2170);top:calc(100% * 190 / 725);
  width:calc(100% * 520 / 2170);height:calc(100% * 220 / 725);
}
</style>
