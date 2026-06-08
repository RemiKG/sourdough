/* ============================================================
   SOURDOUGH · S6 — Forks (per-mood starters)
   ============================================================ */
import { el, asset } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { mascotFor } from './strip'
import { toast } from './toast'

export function openForks() {
  import('./app').then(({ app }) => {
    const card = el('div', { class: 'forkswrap' })
    const render = () => paint(card, () => (card.querySelector('.overlay') ? null : null), app)
    render()
    app.openOverlay(card)
    const unsub = store.subscribe(() => {
      if (!card.isConnected) { unsub(); return }
      paint(card, () => null, app)
    })
  })
}

function paint(card: HTMLElement, _x: () => void, app: any) {
  const starters = store.state.starters
  const activeId = store.state.activeId
  card.innerHTML = `
    <div class="head">
      <span class="sd-eyebrow">forks — per-mood starters</span>
      <h1>One starter per headspace</h1>
      <p>Pinch off a separate starter for a separate headspace. Each one learns on its own — separate cultures for separate moods, never one feed trying to be everything.</p>
    </div>
    <div class="shelf"></div>`
  const shelf = card.querySelector('.shelf')!
  for (const s of starters) {
    const active = s.id === activeId
    const fk = el('div', { class: 'fork' + (active ? ' active' : '') })
    fk.innerHTML = `
      <img src="${asset('art/mascot/' + mascotFor(s.rise))}" alt="">
      <div class="nm">${s.name}</div>
      <div class="tg">${s.tag}</div>
      <div class="rrow"><span class="l">Rise</span><span class="p">${Math.round(s.rise)}%</span></div>
      <div class="sd-meter"><i style="width:${s.rise}%"></i></div>
      <div class="foot">${
        active
          ? `<span class="activepill"><span class="sd-dot" style="background:#4A2A07;box-shadow:none"></span> Active now</span>`
          : `<button class="sd-btn" data-switch="${s.id}">Switch</button>`
      }</div>
      ${starters.length > 1 && !active ? `<button class="del" data-del="${s.id}">Discard</button>` : ''}`
    shelf.append(fk)
  }
  const add = el('div', { class: 'newfork' })
  add.innerHTML = `
    <div class="plus">${icon('plus', 22, { stroke: 'var(--accent-deep)' })}</div>
    <div class="nm">Fork a new starter</div>
    <div class="tg">start fresh, or fork it<br>from one you already feed</div>`
  add.addEventListener('click', () => openCreate(card, app))
  shelf.append(add)

  shelf.querySelectorAll<HTMLButtonElement>('[data-switch]').forEach((b) =>
    b.addEventListener('click', () => {
      const s = starters.find((x) => x.id === b.dataset.switch)!
      store.setActive(s.id)
      toast(`Switched to your ${s.name} starter.`, { icon: icon('fork', 15) })
    }),
  )
  shelf.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation()
      const s = starters.find((x) => x.id === b.dataset.del)!
      confirmDiscard(card, s.id, s.name, app)
    }),
  )
}

function openCreate(card: HTMLElement, app: any) {
  const names = ['Work', 'Sunday', 'Rabbit-hole']
  const taken = new Set(store.state.starters.map((s) => s.name))
  const suggest = names.find((n) => !taken.has(n)) ?? 'New'
  const form = el('div', { class: 'overlay-card', style: { padding: '24px', width: '420px', position: 'relative' } })
  form.innerHTML = `
    <h2 style="font-family:var(--f-wordmark);margin:0 0 4px;font-size:18px;color:var(--ink)">Pinch off a fork</h2>
    <p style="font-size:13px;color:var(--ink-soft);margin:0 0 14px">Name this headspace, and choose whether it starts fresh or inherits what another starter knows.</p>
    <input id="fk-name" placeholder='Name this headspace — e.g. "Work", "Sunday", "Rabbit-hole"' value="${suggest}"
      style="width:100%;font:14px var(--f-ui);padding:11px 14px;border-radius:var(--r-pill);border:1.5px solid var(--hairline);background:var(--surface);color:var(--ink);margin-bottom:12px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px">
      <span style="font-size:12.5px;color:var(--ink-soft);font-weight:700">Start it</span>
      <select id="fk-from" style="flex:1;font:13px var(--f-ui);padding:9px 12px;border-radius:10px;border:1.5px solid var(--hairline);background:var(--surface);color:var(--ink)">
        <option value="">fresh — learn from scratch</option>
        ${store.state.starters.map((s) => `<option value="${s.id}">fork from ${s.name} (knows ${Math.round(s.rise)}%)</option>`).join('')}
      </select>
    </div>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="sd-btn sd-btn--ghost sd-btn--sm" id="fk-cancel">Cancel</button>
      <button class="sd-btn sd-btn--primary sd-btn--sm" id="fk-create">Fork it</button>
    </div>`
  const ov = app.openOverlay(form)
  const close = () => (ov as any).__close()
  form.querySelector('#fk-cancel')!.addEventListener('click', close)
  form.querySelector('#fk-create')!.addEventListener('click', () => {
    const name = (form.querySelector('#fk-name') as HTMLInputElement).value.trim() || suggest
    const fromId = (form.querySelector('#fk-from') as HTMLSelectElement).value || undefined
    const tag = fromId ? `forked from ${store.state.starters.find((s) => s.id === fromId)?.name}` : 'a fresh headspace, learning from scratch'
    const fork = store.addFork(name, tag, fromId)
    close()
    toast(`Fork created — ${fork.name}.`, {
      icon: icon('fork', 15), persist: true,
      action: { label: 'Undo', onClick: () => store.removeFork(fork.id) },
    })
  })
}

function confirmDiscard(card: HTMLElement, id: string, name: string, app: any) {
  const c = el('div', { class: 'overlay-card', style: { padding: '24px', width: '400px', position: 'relative' } })
  c.innerHTML = `
    <h2 style="font-family:var(--f-wordmark);margin:0 0 6px;font-size:17px;color:var(--ink)">Discard the ${name} starter?</h2>
    <p style="font-size:13px;color:var(--ink-soft);margin:0 0 18px;line-height:1.5">This one’s only on your device, so it’s gone for good. Export it first if you want to keep it.</p>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="sd-btn sd-btn--ghost sd-btn--sm" id="dk-cancel">Keep it</button>
      <button class="sd-btn sd-btn--danger sd-btn--sm" id="dk-go">${icon('trash', 14)} Discard</button>
    </div>`
  const ov = app.openOverlay(c)
  c.querySelector('#dk-cancel')!.addEventListener('click', () => (ov as any).__close())
  c.querySelector('#dk-go')!.addEventListener('click', () => {
    store.removeFork(id)
    ;(ov as any).__close()
    toast(`Discarded the ${name} starter.`, { icon: icon('trash', 15) })
  })
}
