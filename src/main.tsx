import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/figtree'
import '@fontsource-variable/inter'
import '@fontsource-variable/lora'
import '@fontsource-variable/playfair-display'
import '@fontsource-variable/nunito'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/caveat'
import './styles.css'
import App from './App'
import { Asker, ThemeProvider, Toasts } from './ui'
import { listenForInstall } from './install'
import { BASE } from './lib'

listenForInstall()
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register(BASE + 'sw.js').catch(() => {}))
createRoot(document.getElementById('root')!).render(<ThemeProvider><BrowserRouter basename={BASE}><App /></BrowserRouter><Asker /><Toasts /></ThemeProvider>)
