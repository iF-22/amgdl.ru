<script setup>
import { onUnmounted, ref, watch } from 'vue'
import { motionAllowed, tiltAvailable, useSceneTilt } from './sceneTilt'

const root = document.documentElement
const dark = ref(root.dataset.theme === 'dark')
const theme = new MutationObserver(()=>{ dark.value = root.dataset.theme === 'dark' })
theme.observe(root, {attributes:true, attributeFilter:['data-theme']})
onUnmounted(()=>theme.disconnect())

const canvas = ref()
const active = ref(false)
const tilt = useSceneTilt(active)

watch(canvas, (surface, _, cleanup)=>{
  if (!surface) return
  let visible = false, scene
  function update() {
    active.value = !!scene && visible && !document.hidden
    if (active.value) scene.play()
    else scene?.pause()
  }
  const observer = new IntersectionObserver(([entry])=>{
    visible = entry.isIntersecting
    update()
  })
  observer.observe(surface)
  document.addEventListener('visibilitychange', update)

  // Keep the CSS painting visible until the first frame, and on devices without WebGL.
  const art = new Image()
  art.src = '/night.webp'
  Promise.all([import('./nightScene'), art.decode()]).then(([{createScene}])=>{
    if (canvas.value !== surface) return
    scene = createScene(surface, art, tilt)
    if (!scene) tiltAvailable.value = false
    update()
  }).catch(error=>{
    if (canvas.value !== surface) return
    tiltAvailable.value = false
    console.warn('Не удалось запустить анимацию шапки', error)
  })

  cleanup(()=>{
    observer.disconnect()
    document.removeEventListener('visibilitychange', update)
    active.value = false
    scene?.dispose()
  })
})
</script>

<template>
  <div v-if="dark" class="night-scene" aria-hidden="true">
    <div class="painting">
      <canvas v-if="motionAllowed" ref="canvas"/>
    </div>
  </div>
</template>

<style>
.hero:has(> .night-scene)::before{content:none}
/* First readable part of the sky underneath the hero's gradient. */
.night-scene{position:absolute;inset:0;z-index:-1;pointer-events:none;container-type:size;--scene-shade:.25}
.plan-hero .night-scene{--scene-shade:.33}
/* Keep the moon and the waterline in frame even in a short, wide header.
   The original painting and its animation share one crop. */
.night-scene .painting{
  --width:min(100cqw,425cqh);
  position:absolute;right:0;top:calc((100cqh - var(--width) * 725 / 2170) * .73);
  width:var(--width);aspect-ratio:2170/725;
  background:var(--art) no-repeat center/100% 100%;
  mask-image:linear-gradient(to right,transparent,#000 20%);
}
.night-scene canvas{display:block;width:100%;height:100%}
@media(max-width:735px){
  .night-scene{--scene-shade:.32}
  .night-scene .painting{
    --width:max(100cqw,308.3cqh);
    left:calc((100cqw - var(--width)) * .49);top:calc((100cqh - var(--width) * 725 / 2170) / 2);
    mask-image:none;
  }
}
@media(max-width:540px){
  .night-scene{--scene-shade:.4}
  .night-scene .painting{--width:calc(100cqh * 2170 / 725);left:calc((100cqw - var(--width)) * .39);top:0}
  /* The title sits in the open sky, leaving the moon and the pine clear. */
  .hero:has(> .night-scene + h1:last-child):not(.welcome .hero){
    justify-content:flex-start;padding-top:18px;
  }
  .hero:not(.welcome .hero) > .night-scene + h1:last-child{
    margin:0;font-size:clamp(28px,9vw,35px);
  }
  .hero:has(> .night-scene + h1:last-child):not(.welcome .hero)::after{
    background:linear-gradient(90deg,var(--mist),transparent 32%);
  }
  .hero:not(.welcome .hero) > .night-scene:has(+ h1:last-child){
    --scene-shade:.18;background:var(--mist);
  }
  .hero:not(.welcome .hero) > .night-scene:has(+ h1:last-child) .painting{
    --width:max(100cqw,clamp(245cqh,130cqw,278cqh));
    left:calc((100cqw - var(--width)) * .96);top:auto;bottom:0;
    mask-image:linear-gradient(transparent,#000 12%);
  }
}
</style>
