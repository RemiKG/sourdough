/* ============================================================
   SOURDOUGH · App orchestrator
   Builds the faux-browser shell, owns route + overlay + popup state, and wires
   the surfaces together. Framework-free: surfaces are render functions.
   ============================================================ */
import { el, clear, asset, wordmark } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { networkCallsOut, onNetworkChange } from '../engine/netmonitor'
import { mountFeed, feed } from './feed'
import { mountStrip } from './strip'
import { renderSettings } from './settings'
import { openPopup } from './popup'

type Route = 'feed' | 'settings'

class App {
  root!: HTMLElement
  private appEl!: HTMLElement
  private viewport!: HTMLElement
  private overlayRoot!: HTMLElement
  private toolBtn!: HTMLButtonElement
  private feedView?: HTMLElement
  route: Route = 'feed'
  private overlays: HTMLElement[] = []
  private popupEl?: HTMLElement

  init(root: HTMLElement) {
    this.root = root
    this.appEl = el('div', { class: 'sd-app' })
    this.appEl.append(this.buildBrowser())
    this.overlayRoot = el('div', { id: 'overlay-root' })
    this.appEl.append(this.overlayRoot)
    this.applyTheme()
    clear(root)
    root.append(this.appEl)

    store.subscribe(() => this.applyTheme())
    onNetworkChange(() => this.updateBadge())
    this.renderRoute()
  }

  private buildBrowser(): HTMLElement {
    const browser = el('div', { class: 'browser' })
    const chrome = el('div', { class: 'chrome' })
    chrome.innerHTML = `
      <div class="tl"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
      <div class="url"><span class="lock">${icon('lock', 13) || lockSvg()}</span> news.ycombinator.com</div>`
    const ext = el('div', { class: 'ext' })
    const puz = el('button', { class: 'puz', title: 'Extensions', html: icon('puzzle', 18) })
    this.toolBtn = el('button', {
      class: 'sd-toolbtn', title: 'Sourdough', 'aria-label': 'Open Sourdough',
      onClick: (e: Event) => { e.stopPropagation(); this.togglePopup() },
    }) as HTMLButtonElement
    this.toolBtn.innerHTML = `<img src="${asset('art/icon/icon-small.svg')}" alt="Sourdough">`
    ext.append(puz, this.toolBtn)
    chrome.append(ext)
    this.viewport = el('div', { class: 'viewport' })
    browser.append(chrome, this.viewport)
    this.updateBadge()
    return browser
  }

  private updateBadge() {
    if (!this.toolBtn) return
    const a = store.active()
    const old = this.toolBtn.querySelector('.badge')
    if (old) old.remove()
    if (store.state.settings.on && !store.state.settings.dnd) {
      const b = el('span', { class: 'badge' }, `${Math.round(a.rise)}%`)
      this.toolBtn.append(b)
    }
    void networkCallsOut()
  }

  // ---- routing ----
  renderRoute() {
    clear(this.viewport)
    if (this.route === 'feed') {
      if (!this.feedView) this.feedView = this.buildFeedView()
      this.viewport.append(this.feedView)
      feed.ensureCurrent()
    } else {
      this.viewport.append(renderSettings())
    }
  }
  private buildFeedView(): HTMLElement {
    const wrap = el('div', { class: 'feed-route' })
    const feed = mountFeed()
    wrap.append(feed)
    const dock = el('div', { class: 'strip-dock' })
    dock.append(mountStrip())
    // place the dock inside the listwrap so feed + strip sit side by side
    const lw = feed.querySelector('.listwrap')!
    lw.append(dock)
    return wrap
  }
  toFeed() { this.route = 'feed'; this.renderRoute() }
  toSettings() { this.closeAllOverlays(); this.closePopup(); this.route = 'settings'; this.renderRoute() }

  // ---- theme ----
  applyTheme() {
    const t = store.state.settings.theme
    let resolved = t
    if (t === 'system') resolved = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dim' : 'cream'
    this.appEl.dataset.theme = resolved
    this.updateBadge?.()
  }

  // ---- overlays ----
  openOverlay(card: HTMLElement, opts: { onClose?: () => void } = {}): HTMLElement {
    const ov = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true' })
    const close = () => {
      ov.remove()
      this.overlays = this.overlays.filter((o) => o !== ov)
      opts.onClose?.()
      restoreFocus()
    }
    ;(ov as any).__close = close
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close() })
    const closeBtn = el('button', { class: 'ov-close', 'aria-label': 'Close', html: icon('x', 16), onClick: close })
    const shell = el('div', { class: 'overlay-card', style: { position: 'relative' } })
    shell.append(closeBtn, card)
    ov.append(shell)
    const restoreFocus = focusTrap(shell)
    this.overlayRoot.append(ov)
    this.overlays.push(ov)
    return ov
  }
  closeTop() {
    const top = this.overlays[this.overlays.length - 1]
    if (top) (top as any).__close()
  }
  closeAllOverlays() { [...this.overlays].forEach((o) => (o as any).__close?.()) }

  // ---- popup ----
  togglePopup() { this.popupEl ? this.closePopup() : this.openPopupNow() }
  private openPopupNow() {
    const rect = this.toolBtn.getBoundingClientRect()
    this.popupEl = openPopup({ right: window.innerWidth - rect.right - 4, top: rect.bottom + 8 })
    this.overlayRoot.append(this.popupEl)
    setTimeout(() => document.addEventListener('mousedown', this.popupOutside), 0)
  }
  private popupOutside = (e: MouseEvent) => {
    if (this.popupEl && !this.popupEl.contains(e.target as Node) && e.target !== this.toolBtn) this.closePopup()
  }
  closePopup() {
    document.removeEventListener('mousedown', this.popupOutside)
    this.popupEl?.remove()
    this.popupEl = undefined
  }
  refreshPopup() { if (this.popupEl) { this.closePopup(); this.openPopupNow() } }
}

function lockSvg() {
  return '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="9" width="11" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>'
}

let lastFocused: Element | null = null
function focusTrap(container: HTMLElement): () => void {
  lastFocused = document.activeElement
  const focusables = () =>
    Array.from(
      container.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((n) => !n.hasAttribute('disabled') && n.offsetParent !== null)
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { app.closeTop(); return }
    if (e.key !== 'Tab') return
    const f = focusables()
    if (!f.length) return
    const first = f[0], last = f[f.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  container.addEventListener('keydown', onKey)
  setTimeout(() => focusables()[0]?.focus(), 30)
  return () => {
    container.removeEventListener('keydown', onKey)
    ;(lastFocused as HTMLElement | null)?.focus?.()
  }
}

export const app = new App()
export { wordmark }
