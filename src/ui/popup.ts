/* ============================================================
   SOURDOUGH · S8 — Toolbar popup (the calm remote)
   ============================================================ */
import { el, wordmark } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { networkCallsOut } from '../engine/netmonitor'
import { openForks } from './forks'
import { openExport } from './exportimport'
import { toast } from './toast'

export function openPopup(pos: { right: number; top: number }): HTMLElement {
  const popup = el('div', { class: 'popup' })
  popup.style.right = pos.right + 'px'
  popup.style.top = pos.top + 'px'
  const render = () => {
    if (!popup.isConnected && (popup as any).__mounted) { unsub(); return }
    paint(popup)
  }
  paint(popup)
  ;(popup as any).__mounted = true
  const unsub = store.subscribe(() => {
    if (!popup.isConnected) { unsub(); return }
    render()
  })
  return popup
}

function paint(popup: HTMLElement) {
  const a = store.active()
  const s = store.state.settings
  const status = !s.on ? ['off', 'var(--ink-faint)'] : s.dnd ? ['resting', 'var(--accent-press)'] : store.active().rise > 60 ? ['fresh', 'var(--ok-green)'] : ['rising…', 'var(--accent-press)']
  const pill = !s.on
    ? `<span class="sd-pill">off</span>`
    : s.dnd
    ? `<span class="sd-pill sd-pill--on">resting</span>`
    : `<span class="sd-pill sd-pill--ok"><span class="sd-dot"></span> fresh</span>`

  popup.innerHTML = `
    <div class="ptop">${wordmark(18)}${pill}</div>
    <div class="prow master">
      <div class="tx">
        <div class="t">Sourdough is ${s.on ? 'on' : 'off'}</div>
        <div class="h">${s.on ? 'Re-ranking this feed for you.' : 'Showing the feed exactly as the site sends it.'}</div>
      </div>
      <button class="sd-toggle ${s.on ? 'on' : ''}" data-act="on" aria-label="Master on/off"></button>
    </div>
    <div class="prow bd">
      <div class="rise"><span class="l">Rise</span><span class="p">${Math.round(a.rise)}%</span></div>
      <div class="sd-meter" style="margin-top:7px"><i style="width:${a.rise}%"></i></div>
      <div class="cap">how warm your starter is</div>
      <div class="pproof"><span>network calls out</span><span class="zero">${networkCallsOut()}</span></div>
    </div>
    <div class="prow bd pfork">
      <span class="l">Active starter</span>
      <button class="sel" data-act="fork">${a.name} ${icon('chevronDown', 12)}</button>
    </div>
    <div class="prow bd master">
      <div class="tx"><div class="t">Do Not Disturb</div><div class="h">Stays quiet — still learning.</div></div>
      <button class="sd-toggle ${s.dnd ? 'on' : ''}" data-act="dnd" aria-label="Do Not Disturb"></button>
    </div>
    <div class="pfoot">
      <a data-act="settings">Settings</a><a data-act="export">Export</a><a data-act="why">Why this?</a>
    </div>`

  const act = (n: string, fn: () => void) => popup.querySelector(`[data-act="${n}"]`)?.addEventListener('click', fn)
  act('on', () => {
    store.toggleOn()
    toast(store.state.settings.on ? 'Back on. Picking up where we left off.' : 'Paused. I’ll rest until you switch me back on.', { icon: icon('shield', 15), force: true })
  })
  act('dnd', () => store.toggleDnd())
  act('fork', () => { closeAndDo(popup, openForks) })
  act('export', () => { closeAndDo(popup, openExport) })
  act('settings', () => import('./app').then(({ app }) => { app.closePopup(); app.toSettings() }))
  act('why', () => {
    import('./app').then(({ app }) => {
      app.closePopup()
      if (app.route !== 'feed') app.toFeed()
      if (store.state.view !== 'sourdough') store.rise()
      import('./strip')
    })
  })
}

function closeAndDo(popup: HTMLElement, fn: () => void) {
  import('./app').then(({ app }) => { app.closePopup(); fn() })
}
