/* Status hierarchy — transient toast (③) + persistent snackbar (④).
   Calm: one at a time, auto-dismiss, ESC-dismissable, suppressed under DND. */
import { el } from './dom'
import { icon as _icon } from './icons'
import { store } from '../engine/store'

let root: HTMLElement
let current: HTMLElement | null = null
let timer: number | undefined

export function initToasts() {
  root = el('div', { class: 'sd-toast-root', id: 'sd-toast-root' })
  document.body.appendChild(root)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') dismiss()
  })
}

function dismiss() {
  if (!current) return
  const c = current
  current = null
  clearTimeout(timer)
  c.classList.remove('in')
  setTimeout(() => c.remove(), 220)
}

export interface ToastOpts {
  action?: { label: string; onClick: () => void }
  persist?: boolean // snackbar (stays until acknowledged/replaced)
  force?: boolean // show even under DND (rare)
  icon?: string
}

/** Show a toast/snackbar. Suppressed when DND is on (the action still happened). */
export function toast(message: string, opts: ToastOpts = {}) {
  if (store.state.settings.dnd && !opts.force) return
  dismiss()
  const node = el('div', { class: 'sd-toast', role: 'status' })
  node.innerHTML =
    (opts.icon ? `<span class="ti">${opts.icon}</span>` : '') + `<span class="tm">${message}</span>`
  if (opts.action) {
    const b = el('button', { class: 'ta', onClick: () => {
      opts.action!.onClick(); dismiss()
    } }, opts.action.label)
    node.appendChild(b)
  }
  const close = el('button', { class: 'tx', 'aria-label': 'Dismiss', onClick: dismiss, html: _icon('x', 13) })
  node.appendChild(close)
  root.appendChild(node)
  current = node
  requestAnimationFrame(() => node.classList.add('in'))
  if (!opts.persist) timer = window.setTimeout(dismiss, 3600)
}
