/* ============================================================
   SOURDOUGH · S9 — Power-user Settings (the pantry, hood up)
   ============================================================ */
import { el, wordmark } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { networkCallsOut } from '../engine/netmonitor'
import { GLASS_KEYS, type FeatureKey } from '../engine/types'
import { makeEveryday } from '../engine/ranker'
import { openExport } from './exportimport'
import { toast } from './toast'

const WEIGHT_LABELS: Record<FeatureKey, string> = {
  taste_sim: 'taste-similarity', dwell: 'dwell time', long_form: 'long-form length',
  source: 'source-affinity', expand: 'expand-rate', recency: 'recency', comment_velocity: 'comment-velocity',
}
const WMAX = 0.5

export function renderSettings(): HTMLElement {
  const route = el('div', { class: 'settings-route' })
  const a = store.active()
  const s = store.state.settings

  const topbar = el('div', { class: 'set-topbar' })
  topbar.innerHTML = `<div class="l">${wordmark(20)}<span class="pg">· Settings</span></div>`
  const back = el('button', { class: 'sd-btn sd-btn--ghost sd-btn--sm' }, '← Back to your feed')
  back.addEventListener('click', () => import('./app').then(({ app }) => app.toFeed()))
  topbar.append(back)

  const layout = el('div', { class: 'set-layout' })
  const side = el('nav', { class: 'set-side' })
  const sections = [['starter', 'Starter'], ['weights', 'Tune weights'], ['signals', 'Signals'], ['look', 'Look & feel'], ['data', 'Your data'], ['privacy', 'Privacy']]
  side.innerHTML = sections
    .map((sec, i) => `<a data-go="${sec[0]}" class="${i === 0 ? 'on' : ''}"><span class="dot"></span> ${sec[1]}</a>`)
    .join('')
  const content = el('div', { class: 'set-content' })

  // ---- Starter ----
  const c1 = card('starter', 'Starter', 'Turn the whole thing on or off. Off means you see the feed exactly as the site sends it.')
  c1.append(
    lineToggle('Sourdough', 'Re-ranking your feed for you.', s.on, () => store.toggleOn()),
    lineToggle('Do Not Disturb', 'No glows, no toasts. It still learns quietly.', s.dnd, () => store.toggleDnd()),
    forkSeg(),
  )

  // ---- Tune weights ----
  const c2 = card('weights', 'Tune your starter', 'Nudge how much each signal matters. Most people never touch this — your starter learns these on its own. But it’s your kitchen.')
  const reset = el('button', { class: 'set-reset' }, 'Reset to learned ↺')
  reset.addEventListener('click', () => {
    const d = makeEveryday().weights
    for (const k of GLASS_KEYS) store.setWeight(k, store.active().id === 'everyday' ? d[k] : store.active().weights[k])
    toast('Weights reset to what your starter learned.', { icon: icon('undo', 15) })
    refreshSliders(c2)
  })
  const h2head = c2.querySelector('h2')!
  const head = el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' } })
  h2head.replaceWith(head)
  head.append(el('h2', { style: { fontFamily: 'var(--f-wordmark)', fontWeight: '700', fontSize: '16px', color: 'var(--ink)', margin: '0' } }, 'Tune your starter'), reset)
  for (const k of GLASS_KEYS) c2.append(weightRow(k))

  // ---- Signals ----
  const c3 = card('signals', 'What it’s allowed to notice', 'Turn off any signal you’d rather it ignore. All of it stays on your device either way.')
  c3.append(
    lineToggle('Dwell time', 'how long you rest on a post', s.signals.dwell, () => store.toggleSignal('dwell')),
    lineToggle('Scroll-past', 'what you skim straight by', s.signals.scrollpast, () => store.toggleSignal('scrollpast')),
    lineToggle('Expand & click', 'what you open to read more', s.signals.expand, () => store.toggleSignal('expand')),
    lineToggle('Comment-velocity', 'a post’s own pace — not about you', s.signals.commentVelocity, () => {
      store.toggleSignal('commentVelocity')
      store.setWeight('comment_velocity', store.state.settings.signals.commentVelocity ? -0.12 : 0)
    }),
  )

  // ---- Look & feel ----
  const c4 = card('look', 'Look & feel', 'Less motion, or match your system theme. We honor “reduce motion” automatically.')
  c4.append(lineToggle('Rising-dough motion', 'the FLIP re-rank animation & glows', s.motion, () => store.setMotion(!store.state.settings.motion)))
  c4.append(themeSeg())

  // ---- Your data ----
  const c5 = card('data', 'Your data', 'Export your starter, import another, or clear everything. There’s no server to clear — it’s all right here.')
  const db = el('div', { class: 'databtns' })
  const exp = el('button', { class: 'sd-btn sd-btn--primary sd-btn--sm', html: `${icon('export', 15)} Export starter (.dough)` })
  exp.addEventListener('click', () => openExport())
  const imp = el('button', { class: 'sd-btn sd-btn--sm' }, 'Import a starter')
  imp.addEventListener('click', () => openExport())
  db.append(exp, imp)
  c5.append(db)

  // ---- Privacy ----
  const c6 = card('privacy', 'Proof, not promises', 'Sourdough makes zero network calls. Open your browser’s Network tab and watch — it stays empty.')
  const proof = el('div', { class: 'set-proof' })
  proof.innerHTML = `<div>network calls out, this session<div class="sub2">nothing has left your device</div></div><span class="zero">${networkCallsOut()}</span>`
  c6.append(proof)

  // ---- Danger ----
  const c7 = card('danger', 'Start over', 'Empties this starter back to plain. Can’t be undone, and there’s no backup on a server. Export it first if you might want it back.')
  c7.classList.add('danger')
  const disc = el('button', { class: 'sd-btn sd-btn--danger sd-btn--sm', html: `${icon('trash', 14)} Discard “${a.name}” starter` })
  disc.addEventListener('click', () => confirmReset())
  c7.append(disc)

  content.append(c1, c2, c3, c4, c5, c6, c7)
  layout.append(side, content)
  route.append(topbar, layout)

  // sidebar scroll-spy + nav
  side.querySelectorAll<HTMLElement>('[data-go]').forEach((aEl) =>
    aEl.addEventListener('click', () => {
      const id = aEl.dataset.go!
      content.querySelector(`#set-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      side.querySelectorAll('a').forEach((x) => x.classList.remove('on'))
      aEl.classList.add('on')
    }),
  )
  return route
}

function card(id: string, title: string, blurb: string): HTMLElement {
  const c = el('div', { class: 'set-card', id: 'set-' + id })
  c.innerHTML = `<h2>${title}</h2><p class="blurb">${blurb}</p>`
  return c
}

function lineToggle(t: string, h: string, on: boolean, onToggle: () => void): HTMLElement {
  const line = el('div', { class: 'set-line' })
  line.innerHTML = `<div class="tx"><div class="t">${t}</div><div class="h">${h}</div></div>`
  const tog = el('button', { class: 'sd-toggle' + (on ? ' on' : ''), 'aria-label': t })
  tog.addEventListener('click', () => { onToggle(); tog.classList.toggle('on') })
  line.append(tog)
  return line
}

function forkSeg(): HTMLElement {
  const line = el('div', { class: 'set-line' })
  line.innerHTML = `<div class="tx"><div class="t">Active starter</div><div class="h">Switch the culture in play.</div></div>`
  const seg = el('span', { class: 'seg' })
  for (const s of store.state.starters) {
    const b = el('b', { class: s.id === store.state.activeId ? 'on' : '' }, s.name)
    b.addEventListener('click', () => {
      store.setActive(s.id)
      seg.querySelectorAll('b').forEach((x) => x.classList.remove('on'))
      b.classList.add('on')
      refreshAllSliders()
    })
    seg.append(b)
  }
  line.append(seg)
  return line
}

function themeSeg(): HTMLElement {
  const line = el('div', { class: 'set-line' })
  line.innerHTML = `<div class="tx"><div class="t">Theme</div><div class="h">cozy by default</div></div>`
  const seg = el('span', { class: 'seg' })
  for (const [val, label] of [['cream', 'Cream'], ['system', 'System'], ['dim', 'Dim']] as const) {
    const b = el('b', { class: store.state.settings.theme === val ? 'on' : '' }, label)
    b.addEventListener('click', () => {
      store.setTheme(val)
      seg.querySelectorAll('b').forEach((x) => x.classList.remove('on'))
      b.classList.add('on')
    })
    seg.append(b)
  }
  line.append(seg)
  return line
}

function weightRow(key: FeatureKey): HTMLElement {
  const row = el('div', { class: 'set-wt', dataset: { wk: key } })
  const v = store.active().weights[key]
  row.innerHTML = `<span class="lab">${WEIGHT_LABELS[key]}</span>`
  const sld = el('div', { class: 'sld' })
  const fill = el('span', { class: 'fill' })
  const thumb = el('span', { class: 'thumb' })
  sld.append(fill, thumb)
  const val = el('span', { class: 'v' }, v.toFixed(2))
  row.append(sld, val)
  const setPct = (value: number) => {
    const pct = Math.max(0, Math.min(100, (value / WMAX) * 100))
    fill.style.width = pct + '%'
    thumb.style.left = pct + '%'
    val.textContent = value.toFixed(2)
  }
  setPct(v)
  const onMove = (clientX: number) => {
    const r = sld.getBoundingClientRect()
    const pct = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
    const value = Math.round(pct * WMAX * 100) / 100
    setPct(value)
    store.setWeight(key, value)
  }
  let dragging = false
  sld.addEventListener('pointerdown', (e) => { dragging = true; sld.setPointerCapture(e.pointerId); onMove(e.clientX) })
  sld.addEventListener('pointermove', (e) => { if (dragging) onMove(e.clientX) })
  sld.addEventListener('pointerup', () => { dragging = false })
  return row
}

function refreshSliders(cardEl: HTMLElement) {
  cardEl.querySelectorAll<HTMLElement>('.set-wt').forEach((row) => {
    const key = row.dataset.wk as FeatureKey
    const v = store.active().weights[key]
    const pct = Math.max(0, Math.min(100, (v / WMAX) * 100))
    row.querySelector<HTMLElement>('.fill')!.style.width = pct + '%'
    row.querySelector<HTMLElement>('.thumb')!.style.left = pct + '%'
    row.querySelector('.v')!.textContent = v.toFixed(2)
  })
}
function refreshAllSliders() {
  const c = document.querySelector<HTMLElement>('#set-weights')
  if (c) refreshSliders(c)
}

function confirmReset() {
  import('./app').then(({ app }) => {
    const a = store.active()
    const c = el('div', { class: 'overlay-card', style: { padding: '24px', width: '400px', position: 'relative' } })
    c.innerHTML = `
      <h2 style="font-family:var(--f-wordmark);margin:0 0 6px;font-size:17px;color:var(--ink)">Start the ${a.name} starter over?</h2>
      <p style="font-size:13px;color:var(--ink-soft);margin:0 0 18px;line-height:1.5">Empties it back to plain. Can’t be undone, and there’s no backup on a server.</p>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="sd-btn sd-btn--ghost sd-btn--sm" id="rs-cancel">Keep it</button>
        <button class="sd-btn sd-btn--danger sd-btn--sm" id="rs-go">${icon('trash', 14)} Start over</button>
      </div>`
    const ov = app.openOverlay(c)
    c.querySelector('#rs-cancel')!.addEventListener('click', () => (ov as any).__close())
    c.querySelector('#rs-go')!.addEventListener('click', () => {
      store.resetActive()
      ;(ov as any).__close()
      app.toFeed()
      toast('Started over. Feed me a little and I’ll rise again.', { icon: icon('undo', 15) })
    })
  })
}
