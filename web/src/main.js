import { createApp } from 'vue'
import '@fontsource-variable/manrope'
import './style.css'
import App from './App.vue'
import { readSection } from './navigation'

// The ticket stays in the URL fragment until this point and never reaches HTTP logs.
const entry = location.hash.slice(1)
if (/^(pair=|notice=|demo$|login$)/.test(entry)) history.replaceState(null,'','/#day')
const initialPage = readSection()
if (initialPage !== 'help') createApp(App, { initialPage, entry }).mount('#app')
