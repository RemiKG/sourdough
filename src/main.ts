/* ============================================================
   SOURDOUGH · boot
   ============================================================ */
import './styles/base.css'
import './styles/app.css'
import { installNetworkMonitor } from './engine/netmonitor'
import { app } from './ui/app'
import { initToasts } from './ui/toast'
import { openWelcome } from './ui/welcome'
import { store } from './engine/store'

// Audit the privacy claim from the very first frame.
installNetworkMonitor()

const root = document.getElementById('app')!
initToasts()
app.init(root)

// react to system theme changes when theme = system
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (store.state.settings.theme === 'system') app.applyTheme()
})

// the one auto-opening surface, exactly once
if (!store.state.welcomed) openWelcome()

// expose for debugging / demo control (no network, purely local)
;(window as any).sourdough = { store, app }
