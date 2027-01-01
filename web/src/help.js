import {createApp} from 'vue'
import '@fontsource-variable/manrope'
import './style.css'
import Help from './Help.vue'
import { rememberSection } from './navigation'

rememberSection('help')
window.addEventListener('pageshow', event => {
  if (event.persisted) rememberSection('help')
})
navigator.serviceWorker?.addEventListener('message', event => {
  if (event.data === 'today') location.assign('/#day')
})
createApp(Help).mount('#app')
