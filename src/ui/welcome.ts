/* ============================================================
   SOURDOUGH · S1 — Welcome (the cozy front door, shown once)
   ============================================================ */
import { el, asset, wordmark } from './dom'
import { store } from '../engine/store'

export function openWelcome() {
  import('./app').then(({ app }) => {
    const card = el('div', { class: 'welcome' })
    card.innerHTML = `
      <div class="wm">${wordmark(30)}</div>
      <div class="mascotwrap">
        <img src="${asset('art/mascot/mascot-awake.svg')}" alt="Sourdough starter">
        <div class="bubble">hi — feed me a little and I’ll rise.</div>
      </div>
      <h1>Your starter is awake</h1>
      <p class="sub">A personal recommendation starter that lives only on your device, re-ranks your feed for <b>YOU</b>, and tells you why — in plain words.</p>
      <p class="lock">Own your algorithm. On-device. <span class="am">0% rented.</span></p>
      <button class="sd-btn sd-btn--primary cta" id="wel-go">Open Hacker News and start browsing →</button>
      <p class="helper">That’s it. No login, no account. Just scroll like normal — it learns what you linger on.</p>
      <div class="proofrow">
        <div class="pf">
          <div class="ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3E9E54" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 17a3.5 3.5 0 0 1 0-7 5 5 0 0 1 9.5-1.5"/><path d="M16 11a3.2 3.2 0 0 1 1 6.2"/><path d="M4 4l16 16"/></svg></div>
          <div class="t">Nothing leaves your device</div>
          <div class="d">zero network calls — provably</div>
        </div>
        <div class="pf">
          <div class="ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#43210E" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4.5"/></svg></div>
          <div class="t">No account, no tracking</div>
          <div class="d">it’s just you and your jar</div>
        </div>
        <div class="pf">
          <div class="ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#43210E" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0l-3.5-3.5M12 14l3.5-3.5"/><path d="M5 17v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2"/></svg></div>
          <div class="t">Yours to export, anytime</div>
          <div class="d">carry your taste as a file</div>
        </div>
      </div>
      <div class="foot">
        <a id="wel-settings">Power-user settings →</a>
        <span class="rea">You can pause or switch me off anytime. I won’t take it personally.</span>
      </div>`

    const ov = app.openOverlay(card, { onClose: () => store.setWelcomed() })
    card.querySelector('#wel-go')!.addEventListener('click', () => (ov as any).__close())
    card.querySelector('#wel-settings')!.addEventListener('click', () => {
      ;(ov as any).__close()
      app.toSettings()
    })
  })
}
