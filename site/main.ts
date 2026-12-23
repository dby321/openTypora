import { createApp } from 'vue'
import './style.css'
import HomePage from './pages/HomePage.vue'
import PluginsPage from './pages/PluginsPage.vue'
import GuidesPage from './pages/GuidesPage.vue'

const el = document.getElementById('app')
const page = el?.dataset.page || 'home'
const Root = page === 'plugins' ? PluginsPage : page === 'guides' ? GuidesPage : HomePage

const link = document.createElement('link')
link.rel = 'icon'
link.type = 'image/png'
link.href = './assets/icon.png'
document.head.appendChild(link)

createApp(Root).mount('#app')
