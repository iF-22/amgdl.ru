import { createApp } from 'vue'
import '@fontsource-variable/manrope'
import './style.css'
import App from './App.vue'
import { readSection } from './navigation'

const initialPage = readSection()
if (initialPage !== 'help') createApp(App, { initialPage }).mount('#app')
