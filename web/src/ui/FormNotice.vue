<script setup>
import { ref, watch } from 'vue'
import { viewRect } from './viewport'
import { CircleAlert, X } from 'lucide-vue-next'
const message = defineModel({type:String})
const notice = ref()
const compact = ref(false)

// Editors and hints have a dedicated space for feedback. Short dialogs
// use the space above them when available, otherwise an inline row.
watch(notice, (el, _, cleanup)=>{
  if (!el) return
  const dialog = el.closest('.modal')
  if (!dialog || el.closest('[data-form-start], .form-guidance')) return
  // Keep a centred editor at its natural height when validation inserts a
  // message. The extra content stays reachable via the same dialog scroll.
  if (el.closest('[data-form-end]')) {
    const form = el.closest('form')
    const fit = ()=>dialog.style.setProperty('--editor-height',
      form.getBoundingClientRect().height-el.getBoundingClientRect().height+'px')
    const observer = new ResizeObserver(fit)
    observer.observe(form)
    observer.observe(el)
    fit()
    cleanup(()=>{
      observer.disconnect()
      dialog.style.removeProperty('--editor-height')
    })
    return
  }
  const view = window.visualViewport
  const fit = ()=>{
    compact.value ||= dialog.getBoundingClientRect().top - viewRect().top < el.offsetHeight + 24
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(el)
  observer.observe(dialog)
  view?.addEventListener('resize', fit)
  cleanup(()=>{
    observer.disconnect()
    view?.removeEventListener('resize', fit)
    compact.value = false
  })
}, {flush:'post'})
</script>

<template>
  <div v-if="message" ref="notice" role="alert" class="form-notice" :class="{'inline-notice':compact}">
    <CircleAlert :size="20" aria-hidden="true"/>
    <span>{{message}}</span>
    <button class="icon" type="button" aria-label="Скрыть сообщение" @click="message=''"><X/></button>
  </div>
</template>

<style scoped>
.form-notice{
  position:fixed;inset:max(12px,env(safe-area-inset-top)) 12px auto;z-index:5;
  margin:auto;max-width:440px;display:flex;align-items:center;
  padding:var(--gap-sm) var(--gap-sm) var(--gap-sm) var(--gap-lg);gap:var(--gap-sm);
  border-radius:var(--radius-lg);background:var(--paper);color:var(--danger);border:1px solid currentColor;
  box-shadow:var(--shadow-menu);font-size:var(--label);font-weight:650;overflow-wrap:anywhere;
}
.form-notice.inline-notice,:is(.form-guidance,[data-form-start],[data-form-end])>.form-notice{
  position:static;max-width:none;width:100%;margin:0;box-shadow:none;
  padding:var(--gap-xs) var(--gap-sm);font-size:var(--caption);
}
[data-form-end]>.form-notice{
  border-radius:0;border-width:1px 0 0;padding-left:var(--pad);
}
[data-form-start]>.form-notice{
  grid-column:1/-1;background:var(--paper);padding:3px var(--gap-sm);
}
.icon{margin-left:auto}
</style>
