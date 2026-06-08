/* ============================================================
   SOURDOUGH · S2 — the ambient in-page strip / starter panel
   The primary working surface: rise, live signals / network:0, what it's
   learned, and the action row. Collapses to a slim edge tab.
   ============================================================ */
import { el, asset, wordmark } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { networkCallsOut } from '../engine/netmonitor'
import { feed } from './feed'
import { openSteer } from './steer'
import { openForks } from './forks'
import { openExport } from './exportimport'
import { toast } from './toast'

export function mascotFor(rise: number): string {
  if (rise < 16) return 'mascot-dormant.svg'
  if (rise < 48) return 'mascot-awake.svg'
  if (rise < 90) return 'mascot-rising.svg'
  return 'mascot-beaming.svg'
}

class Strip {
  el!: HTMLElement
  private collapsed = false

  mount(): HTMLElement {
    this.el = el('div', { class: 'strip' })
    this.render()
    store.subscribe(() => this.render())
    store.onTick(() => this.tick())
    return this.el
  }

  private tick() {
    const a = store.active()
    const sig = this.el.querySelector('#sp-signals')
    if (sig) sig.textContent = a.signals.toLocaleString()
    const pct = this.el.querySelector('#sp-rise-pct')
    if (pct) pct.textContent = Math.round(a.rise) + '%'
    const fill = this.el.querySelector<HTMLElement>('#sp-meter-fill')
    if (fill) fill.style.width = a.rise + '%'
    const tabPct = this.el.querySelector('#sp-tab-pct')
    if (tabPct) tabPct.textContent = Math.round(a.rise) + '%'
    const tabFill = this.el.querySelector<HTMLElement>('#sp-tab-fill')
    if (tabFill) tabFill.style.height = a.rise + '%'
  }

  toggleCollapsed(v?: boolean) {
    this.collapsed = v ?? !this.collapsed
    this.render()
  }

  private render() {
    const a = store.active()
    const on = store.state.settings.on
    const sour = store.state.view === 'sourdough' && on
    this.el.className = 'strip' + (this.collapsed ? ' collapsed' : '')

    if (this.collapsed) {
      this.el.onclick = () => this.toggleCollapsed(false)
      this.el.innerHTML = `
        <img src="${asset('art/mascot/' + mascotFor(a.rise))}" alt="Open your starter">
        <div class="v" id="sp-tab-pct">${Math.round(a.rise)}%</div>
        <div class="vm"><i id="sp-tab-fill" style="height:${a.rise}%"></i></div>`
      return
    }
    this.el.onclick = null

    if (!on) {
      this.renderPaused()
      return
    }

    const learned = this.chips(a)
    const net = networkCallsOut()
    const statusLine = sour
      ? `<span class="sd-dot"></span> warm · re-ranking this page live`
      : `<span class="sd-dot" style="background:var(--accent-deep);box-shadow:0 0 0 3px rgba(194,132,42,.16)"></span> ready · tap Sourdough to rise`

    this.el.innerHTML = `
      <div class="sp-toprow">
        ${wordmark(18)}
        <div class="sp-icons">
          <button class="ico-btn" title="Settings" data-act="settings">${icon('sliders', 16)}</button>
          <button class="ico-btn" title="Minimise" data-act="min">${icon('chevronRight', 16)}</button>
        </div>
      </div>
      <div class="sp-hero">
        <img src="${asset('art/mascot/' + mascotFor(a.rise))}" alt="starter">
        <div>
          <div class="nm">${a.name} starter</div>
          <div class="st">${statusLine}</div>
        </div>
      </div>
      <div class="sp-rise"><span class="lbl">Rise</span><span class="pct" id="sp-rise-pct">${Math.round(a.rise)}%</span></div>
      <div class="sd-meter sd-meter--tall"><i id="sp-meter-fill" style="width:${a.rise}%"></i></div>
      <div class="sp-readout">
        <div class="ln">signals captured <span class="n" id="sp-signals">${a.signals.toLocaleString()}</span></div>
        <div class="ln">network calls out <span class="zero">${net}</span></div>
        <div class="ln">re-rank latency <span class="n">&lt;16ms</span>/card</div>
      </div>
      <div class="sp-sect">what it has learned</div>
      <div class="sp-chips">${learned}</div>
      <div class="sp-acts">
        <button class="sd-btn sd-btn--primary" data-act="steer">${icon('steer', 16)} Steer</button>
        <button class="sd-btn" data-act="why">${icon('why', 16)} Why this?</button>
        <button class="sd-btn" data-act="fork">${icon('fork', 16)} Fork</button>
        <button class="sd-btn" data-act="export">${icon('export', 16)} Export</button>
      </div>
      <div class="sp-foot">
        <span class="seg" role="tablist" aria-label="Feed order">
          <b data-view="original" class="${sour ? '' : 'on'}">Original</b>
          <b data-view="sourdough" class="${sour ? 'on' : ''}" ${!sour ? 'style="box-shadow:var(--glow-soft)"' : ''}>Sourdough</b>
        </span>
        <span class="sp-dnd">Quiet <button class="sd-toggle ${store.state.settings.dnd ? 'on' : ''}" data-act="dnd" aria-label="Do Not Disturb"></button></span>
      </div>`

    this.wire()
  }

  private renderPaused() {
    const a = store.active()
    this.el.innerHTML = `
      <div class="sp-toprow">
        ${wordmark(18)}
        <div class="sp-icons"><button class="ico-btn" title="Minimise" data-act="min">${icon('x', 15)}</button></div>
      </div>
      <div class="sp-hero">
        <img src="${asset('art/mascot/mascot-dormant.svg')}" alt="starter resting">
        <div>
          <div class="nm">${a.name} starter</div>
          <div class="st" style="color:var(--ink-faint)">resting · your feed is untouched</div>
        </div>
      </div>
      <div class="paused-line">Paused. Your feed is exactly as the site sends it. <br>Switch me back on whenever.</div>
      <div class="sp-acts" style="grid-template-columns:1fr">
        <button class="sd-btn sd-btn--primary" data-act="on">Wake your starter</button>
      </div>`
    this.el.querySelector('[data-act="on"]')?.addEventListener('click', () => { store.setOn(true); toast('Back on. Picking up where we left off.', { icon: icon('sparkle', 15) }) })
    this.el.querySelector('[data-act="min"]')?.addEventListener('click', () => this.toggleCollapsed(true))
  }

  private chips(a = store.active()): string {
    const rules = a.rules.slice(0, 4)
    const extra = Math.max(0, (a.rules.length || 0) - 4) + 5
    const chip = (label: string) => {
      const down = label.includes('▼')
      return `<span class="sd-chip ${down ? 'sd-chip--sank' : 'sd-chip--active'}">${label}</span>`
    }
    return rules.map((r) => chip(r.label)).join('') + `<span class="sd-chip">+${extra} more</span>`
  }

  private wire() {
    const act = (name: string, fn: (e: Event) => void) =>
      this.el.querySelector(`[data-act="${name}"]`)?.addEventListener('click', fn)
    act('settings', () => import('./app').then((m) => m.app.toSettings()))
    act('min', (e) => { e.stopPropagation(); this.toggleCollapsed(true) })
    act('steer', () => openSteer())
    act('fork', () => openForks())
    act('export', () => openExport())
    act('why', () => {
      // open the #1 card's why in the feed
      if (store.state.view !== 'sourdough') store.rise()
      setTimeout(() => {
        const top = feed.list?.querySelector<HTMLButtonElement>('.row .whybtn')
        top?.click()
        top?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, store.state.settings.motion ? 700 : 50)
    })
    act('dnd', () => {
      store.toggleDnd()
      if (store.state.settings.dnd) toast('Quiet mode on — no glows, no toasts. Still learning.', { icon: icon('shield', 15), force: true })
    })
    this.el.querySelectorAll<HTMLElement>('[data-view]').forEach((b) =>
      b.addEventListener('click', () => {
        const v = b.dataset.view as 'original' | 'sourdough'
        if (v === 'sourdough') {
          store.rise()
          if (!store.state.settings.dnd) {
            const { scored } = store.scored()
            const rose = scored.filter((s) => s.direction === 'rose').length
            const sank = scored.filter((s) => s.direction === 'sank').length
            setTimeout(() => toast(`Same feed. Your recipe. ${rose} rose, ${sank} sank — each tells you why.`, { icon: icon('sparkle', 15) }), 500)
          }
        } else store.setView('original')
      }),
    )
  }
}

export const strip = new Strip()
export function mountStrip(): HTMLElement {
  return strip.mount()
}
