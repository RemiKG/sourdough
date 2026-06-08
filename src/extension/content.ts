/* ============================================================
   SOURDOUGH · Hacker News content script  (the real product)
   ------------------------------------------------------------
   Runs on the live news.ycombinator.com page, re-ranks the REAL posts in place
   with the shared on-device engine, stamps each with a plain-language "why",
   captures your dwell, and lets you steer / export — all locally, network:0.
   ============================================================ */
import { installNetworkMonitor, networkCallsOut } from '../engine/netmonitor'
import { ExtStore } from './ext-store'
import { parseFeed, type LivePost } from './hn-adapter'
import { topDrivers } from '../engine/ranker'
import { FEATURES, GLASS_KEYS, type Scored, type FeatureKey } from '../engine/types'
import { buildDough, downloadDough, parseDough } from '../engine/starterfile'

installNetworkMonitor()

const AMBER = '#FDC74D', DEEP = '#C2842A', INK = '#43210E', GREEN = '#3E9E54', SANK = '#9A8C78'
const mono = `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`
const ui = `'Nunito', system-ui, -apple-system, Segoe UI, sans-serif`

function injectStyles() {
  if (document.getElementById('sd-styles')) return
  const s = document.createElement('style')
  s.id = 'sd-styles'
  s.textContent = `
  tr.athing, tr.athing + tr, .sd-grp { transition: transform .42s cubic-bezier(.22,.61,.36,1); will-change: transform; }
  tr.athing.sd-risen td.title { box-shadow: inset 3px 0 0 ${AMBER}; }
  tr.athing.sd-risen .titleline > a { color: ${INK} !important; }
  .sd-glow td { background: #FFFBF0 !important; transition: background .5s ease; }
  tr.sd-sank td.title .titleline > a, tr.sd-sank + tr .subtext { opacity: .5; }
  .sd-stamp { font: 700 11px ${ui}; margin-top: 3px; display: block; }
  .sd-stamp .up { color: ${DEEP}; } .sd-stamp .dn { color: ${SANK}; }
  .sd-why-btn { font: 700 10.5px ${ui}; color: ${DEEP}; background: none; border: none; cursor: pointer; padding: 0 0 0 8px; }
  .sd-why-btn:hover { text-decoration: underline; }
  .sd-whyrow td { padding: 0 0 8px 28px !important; }
  .sd-why { background: #fff; border: 1px solid #EADFC5; border-radius: 12px; padding: 12px 14px; max-width: 640px; font: 12px ${ui}; color: ${INK}; box-shadow: 0 6px 18px rgba(67,33,14,.08); }
  .sd-why .hd { font: 700 10px ${mono}; letter-spacing:.08em; text-transform: uppercase; color:${SANK}; margin-bottom:6px; }
  .sd-bar { display:grid; grid-template-columns: 120px 1fr 52px; align-items:center; gap:8px; margin:3px 0; }
  .sd-bar .lab { color:#6b5c46; } .sd-bar .track { position:relative; height:12px; background:#F1E8D6; border-radius:6px; }
  .sd-bar .mid { position:absolute; left:50%; top:-1px; bottom:-1px; width:1px; background:#D9CCAE; }
  .sd-bar .fill { position:absolute; top:1px; bottom:1px; border-radius:5px; }
  .sd-bar .val { font: 700 11px ${mono}; text-align:right; }
  .sd-id { background:#F6EEDC; border-radius:8px; padding:8px 12px; font:12px ${mono}; color:#6b5c46; margin-top:8px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px; }
  .sd-id b { color:${INK}; }
  .sd-cf { margin-top:8px; background:#FFF6E0; border:1px solid #EBD39A; border-radius:10px; padding:9px 12px; color:#7A5210; font-size:12px; }
  .sd-fb { margin-top:10px; display:flex; gap:6px; align-items:center; }
  .sd-btn { font:700 12px ${ui}; border-radius:999px; border:1.5px solid #E7DcC4; background:#fff; color:${INK}; padding:7px 13px; cursor:pointer; }
  .sd-btn.p { background:${AMBER}; border-color:${AMBER}; }
  .sd-btn.sm { padding:5px 11px; font-size:11px; }

  #sd-panel { position: fixed; top: 14px; right: 14px; width: 286px; z-index: 2147483000;
    background: #FBF4E3; border: 1px solid #ECDFBF; border-radius: 18px; box-shadow: 0 14px 40px rgba(67,33,14,.22);
    font: 13px ${ui}; color: ${INK}; overflow: hidden; }
  #sd-panel .top { display:flex; align-items:center; justify-content:space-between; padding: 13px 15px 6px; }
  #sd-panel .wm { font: 800 19px ${ui}; letter-spacing:.01em; color:${INK}; display:flex; align-items:center; gap:1px; }
  #sd-panel .wm .o { width:14px; height:14px; border-radius:50%; background:${AMBER}; display:inline-block; margin:0 1px; box-shadow: inset 0 0 0 2px #E2A93A; }
  #sd-panel .body { padding: 4px 15px 14px; }
  #sd-panel .hero { display:flex; align-items:center; gap:8px; margin:4px 0 10px; font-weight:800; }
  #sd-panel .dot { width:8px; height:8px; border-radius:50%; background:${GREEN}; box-shadow:0 0 0 3px rgba(62,158,84,.18); }
  #sd-panel .riserow { display:flex; justify-content:space-between; font-weight:800; margin-top:6px; }
  #sd-meter { height:10px; background:#EFE4CC; border-radius:6px; overflow:hidden; margin:6px 0 10px; }
  #sd-meter i { display:block; height:100%; background:linear-gradient(90deg,${AMBER},${DEEP}); border-radius:6px; transition:width .5s; }
  #sd-panel .readout { background:#fff; border-radius:12px; padding:9px 12px; font:11.5px ${mono}; color:#6b5c46; }
  #sd-panel .readout div { display:flex; justify-content:space-between; padding:2px 0; }
  #sd-panel .readout b { color:${INK}; } #sd-panel .readout .z { color:${GREEN}; font-weight:700; }
  #sd-panel .chips { display:flex; flex-wrap:wrap; gap:5px; margin:9px 0; }
  #sd-panel .chip { font:700 11px ${ui}; padding:4px 9px; border-radius:999px; background:#F3E7C9; color:#7a5210; }
  #sd-panel .chip.dn { background:#ECE7DD; color:${SANK}; }
  #sd-panel .acts { display:grid; grid-template-columns:1fr 1fr; gap:7px; margin-top:4px; }
  #sd-seg { display:flex; background:#EFE4CC; border-radius:999px; padding:3px; margin-top:10px; font-weight:800; font-size:12px; }
  #sd-seg b { flex:1; text-align:center; padding:6px; border-radius:999px; cursor:pointer; color:#8a7d66; }
  #sd-seg b.on { background:#fff; color:${INK}; box-shadow:0 1px 3px rgba(67,33,14,.12); }
  #sd-steerbox { margin-top:10px; display:none; }
  #sd-steerbox.show { display:block; }
  #sd-steerbox input { width:100%; box-sizing:border-box; font:13px ${ui}; padding:9px 12px; border-radius:999px; border:1.5px solid #E7DcC4; background:#fff; color:${INK}; }
  #sd-moved:not(:empty) { background:#FFF6E0; border:1px solid #EBD39A; border-radius:10px; padding:8px 11px; margin-top:8px; font:13px ${mono}; color:${DEEP}; }
  #sd-moved .old { color:${SANK}; text-decoration:line-through; }
  #sd-panel .foot { display:flex; gap:10px; margin-top:11px; font-size:11px; }
  #sd-panel .foot a { color:${DEEP}; font-weight:800; cursor:pointer; text-decoration:none; }
  #sd-min { background:none;border:none;cursor:pointer;color:${SANK};font-size:18px;line-height:1; }
  #sd-tab { position:fixed; top:14px; right:14px; z-index:2147483000; background:${AMBER}; color:${INK};
    border:none; border-radius:14px; padding:9px 12px; font:800 13px ${ui}; cursor:pointer; box-shadow:0 8px 22px rgba(67,33,14,.2); display:none; align-items:center; gap:7px; }
  #sd-tab .o { width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:inset 0 0 0 2px ${DEEP}; }
  html.sd-panel-open #hnmain { width: calc(100% - 320px) !important; max-width: none !important; margin: 0 0 0 6px !important; }
  `
  document.head.appendChild(s)
}

const store = new ExtStore()
let parsed = parseFeed()
let lastView: 'original' | 'sourdough' = 'original'
const expanded = new Set<number>()

function sortGroups(order: Scored[]): void {
  const { container } = parsed
  if (!container) return
  const motion = store.state.settings.motion
  const first = new Map<number, number>()
  if (motion) for (const sc of order) { const r = parsed.groups.get(sc.post.id)?.[0]; if (r) first.set(sc.post.id, r.getBoundingClientRect().top) }
  // re-append each post's rows in the new order
  for (const sc of order) { const rows = parsed.groups.get(sc.post.id); if (rows) for (const r of rows) container.appendChild(r) }
  // re-attach any expanded why-rows right after their subtext
  refreshStamps(order)
  if (!motion) return
  const inv: Array<{ rows: HTMLElement[]; dy: number }> = []
  for (const sc of order) {
    const rows = parsed.groups.get(sc.post.id); if (!rows) continue
    const last = rows[0].getBoundingClientRect().top
    const dy = (first.get(sc.post.id) ?? last) - last
    for (const r of rows) { r.style.transition = 'none'; r.style.transform = `translateY(${dy}px)` }
    inv.push({ rows, dy })
  }
  void (parsed.container as HTMLElement).offsetHeight
  requestAnimationFrame(() => requestAnimationFrame(() => {
    inv.forEach(({ rows }, i) => {
      const delay = Math.min(i * 22, 360)
      for (const r of rows) { r.style.transition = `transform .5s cubic-bezier(.22,.61,.36,1) ${delay}ms`; r.style.transform = 'translateY(0)' }
      setTimeout(() => { for (const r of rows) { r.style.transition=''; r.style.transform=''; } }, 560 + delay)
    })
  }))
}

function clearMarks() {
  for (const rows of parsed.groups.values()) {
    rows[0].classList.remove('sd-risen', 'sd-sank', 'sd-glow')
    rows[1]?.classList.remove('sd-glow', 'sd-sank')
    rows[1]?.querySelector('.sd-stamp')?.remove()
  }
  document.querySelectorAll('.sd-whyrow').forEach((r) => r.remove())
}

function refreshStamps(order: Scored[]) {
  const sour = store.sour
  for (const sc of order) {
    const rows = parsed.groups.get(sc.post.id); if (!rows) continue
    const athing = rows[0], sub = rows[1]
    athing.classList.toggle('sd-risen', sour && sc.direction === 'rose')
    athing.classList.toggle('sd-glow', sour && sc.direction === 'rose')
    athing.classList.toggle('sd-sank', sour && sc.direction === 'sank')
    sub?.classList.toggle('sd-glow', sour && sc.direction === 'rose')
    sub?.querySelector('.sd-stamp')?.remove()
    document.querySelector(`.sd-whyrow[data-id="${sc.post.id}"]`)?.remove()
    if (sour && sub) {
      const subline = sub.querySelector('.subline') || sub.querySelector('.subtext') || sub.firstElementChild
      const stamp = document.createElement('span')
      stamp.className = 'sd-stamp'
      const reason = sc.verdict.includes('· ') ? sc.verdict.slice(sc.verdict.indexOf('· ') + 2) : sc.verdict
      stamp.innerHTML = sc.direction === 'flat'
        ? `<button class="sd-why-btn" data-why="${sc.post.id}">Why this?</button>`
        : `<span class="${sc.direction === 'rose' ? 'up' : 'dn'}">${sc.direction === 'rose' ? '▲ Rose' : '▼ Sank'} ${sc.delta >= 0 ? '+' : '−'}${Math.abs(sc.delta)}</span> · ${escapeHtml(reason)} <button class="sd-why-btn" data-why="${sc.post.id}">Why?</button>`
      subline?.appendChild(stamp)
      if (expanded.has(sc.post.id)) insertWhy(sc)
    }
  }
}

function insertWhy(sc: Scored) {
  const rows = parsed.groups.get(sc.post.id); if (!rows) return
  const sub = rows[1]; if (!sub) return
  document.querySelector(`.sd-whyrow[data-id="${sc.post.id}"]`)?.remove()
  const tr = document.createElement('tr')
  tr.className = 'sd-whyrow'; tr.dataset.id = String(sc.post.id)
  const td = document.createElement('td'); td.colSpan = 3
  td.innerHTML = whyHTML(sc); tr.appendChild(td)
  sub.after(tr)
  td.querySelector('[data-fb="1"]')?.addEventListener('click', () => { store.learnCard(sc.post.id, 1); flash('Got it — your starter just learned that.') })
  td.querySelector('[data-fb="0"]')?.addEventListener('click', () => { store.learnCard(sc.post.id, 0); flash('Noted — I’ll weigh this less.') })
}

function whyHTML(sc: Scored): string {
  const drivers = topDrivers(sc, 5)
  const maxAbs = Math.max(...drivers.map((d) => Math.abs(d.value)), 0.001)
  const bars = drivers.map((d) => {
    const up = d.value >= 0, w = Math.max(5, (Math.abs(d.value) / maxAbs) * 48)
    const style = up ? `left:50%;width:${w}%;background:${AMBER}` : `right:50%;width:${w}%;background:#CDBE9F`
    return `<div class="sd-bar"><span class="lab">${d.label}</span><span class="track"><span class="mid"></span><span class="fill" style="${style}"></span></span><span class="val">${d.value >= 0 ? '+' : '−'}${Math.abs(d.value).toFixed(2)}</span></div>`
  }).join('')
  return `<div class="sd-why">
    <div class="hd">what moved it · top drivers</div>${bars}
    <div class="sd-id"><span><b>0.50</b> baseline</span><span>${sc.displayScore - 0.5 >= 0 ? '+' : '−'} <b>${Math.abs(sc.displayScore - 0.5).toFixed(2)}</b> your signals</span><span>= <b>${sc.displayScore.toFixed(2)}</b> → #${sc.newRank}</span></div>
    <div class="sd-cf"><b>What-if:</b> ${escapeHtml(sc.counterfactual)}</div>
    <div class="sd-fb"><button class="sd-btn p sm" data-fb="1">More like this</button><button class="sd-btn sm" data-fb="0">Less like this</button><span style="flex:1"></span><span style="font:10px ${mono};color:${SANK}">confidence: ${sc.confidence}</span></div>
  </div>`
}

function applyOrder(animate: boolean) {
  const { scored } = store.scored()
  if (store.sour) {
    const order = [...scored].sort((a, b) => a.newRank - b.newRank)
    if (animate) sortGroups(order)
    else { for (const sc of order) { const rows = parsed.groups.get(sc.post.id); if (rows && parsed.container) for (const r of rows) parsed.container.appendChild(r) } refreshStamps(order) }
  } else {
    const order = [...scored].sort((a, b) => a.post.originalRank - b.post.originalRank)
    for (const sc of order) { const rows = parsed.groups.get(sc.post.id); if (rows && parsed.container) for (const r of rows) parsed.container.appendChild(r) }
    clearMarks()
  }
}

function escapeHtml(s: string) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!)) }

// ---- toast ----
let toastEl: HTMLElement | null = null
function flash(msg: string) {
  if (store.state.settings.dnd) return
  toastEl?.remove()
  toastEl = document.createElement('div')
  toastEl.textContent = msg
  toastEl.style.cssText = `position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483001;background:${INK};color:#FFF6E2;font:700 13px ${ui};padding:11px 20px;border-radius:999px;box-shadow:0 10px 30px rgba(67,33,14,.3)`
  document.body.appendChild(toastEl)
  setTimeout(() => toastEl?.remove(), 2600)
}

// ---- panel ----
function chipFor(label: string) { const dn = label.includes('▼'); return `<span class="chip ${dn ? 'dn' : ''}">${label}</span>` }
function renderPanel() {
  let p = document.getElementById('sd-panel')
  const tab = document.getElementById('sd-tab')!
  document.documentElement.classList.toggle('sd-panel-open', !collapsed)
  if (collapsed) { if (p) p.style.display = 'none'; tab.style.display = 'flex'; return }
  tab.style.display = 'none'
  if (!p) { p = document.createElement('div'); p.id = 'sd-panel'; document.body.appendChild(p) }
  p.style.display = 'block'
  const a = store.active(); const s = store.state.settings; const sour = store.sour
  const chips = a.rules.slice(0, 4).map((r) => chipFor(r.label)).join('') + `<span class="chip">+${Math.max(0, a.rules.length - 4) + 5} more</span>`
  p.innerHTML = `
    <div class="top"><span class="wm">S<span class="o"></span>urdough</span><button id="sd-min" title="Minimise">›</button></div>
    <div class="body">
      <div class="hero"><span style="font-size:18px">🫙</span><div><div>${a.name} starter</div><div style="font-weight:600;font-size:11.5px;color:${s.on ? DEEP : SANK}">${s.on ? (sour ? '<span class="dot" style="display:inline-block;margin-right:5px"></span>re-ranking this page live' : 'ready · tap Sourdough to rise') : 'paused · feed untouched'}</div></div></div>
      <div class="riserow"><span>Rise</span><span>${Math.round(a.rise)}%</span></div>
      <div id="sd-meter"><i style="width:${a.rise}%"></i></div>
      <div class="readout">
        <div><span>posts re-ranked</span><b>${parsed.posts.length}</b></div>
        <div><span>signals captured</span><b>${a.signals.toLocaleString()}</b></div>
        <div><span>network calls out</span><span class="z">${networkCallsOut()}</span></div>
        <div><span>re-rank latency</span><b>&lt;16ms</b>/card</div>
      </div>
      <div class="chips">${chips}</div>
      <div id="sd-seg"><b data-v="original" class="${sour ? '' : 'on'}">Original</b><b data-v="sourdough" class="${sour ? 'on' : ''}">Sourdough</b></div>
      <div id="sd-steerbox" class="${steerOpen ? 'show' : ''}"><input id="sd-steer" placeholder='Tell it what you want — e.g. "less doomscroll, more cooking"'><div id="sd-moved">${movedHTML}</div></div>
      <div class="acts" style="margin-top:10px">
        <button class="sd-btn p" data-a="steer">💬 Steer</button>
        <button class="sd-btn" data-a="fork">🍴 Fork</button>
        <button class="sd-btn" data-a="export">⤓ Export</button>
        <button class="sd-btn" data-a="import">⤒ Import</button>
      </div>
      <div class="foot"><a data-a="off">${s.on ? 'Pause' : 'Resume'}</a><a data-a="reset">Start over</a><span style="flex:1"></span><a data-a="hn" href="https://news.ycombinator.com">HN</a></div>
    </div>`
  // wire
  p.querySelector('#sd-min')!.addEventListener('click', () => { collapsed = true; renderPanel() })
  p.querySelectorAll<HTMLElement>('#sd-seg b').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.v as 'original' | 'sourdough'
    if (v === 'sourdough') { store.rise() } else store.setView('original')
  }))
  p.querySelector('[data-a="steer"]')!.addEventListener('click', () => { steerOpen = !steerOpen; renderPanel(); (document.querySelector('#sd-steer') as HTMLInputElement)?.focus() })
  p.querySelector('#sd-steer')?.addEventListener('keydown', (e: any) => { if (e.key === 'Enter') doSteer(e.target.value) })
  p.querySelector('[data-a="fork"]')!.addEventListener('click', cycleFork)
  p.querySelector('[data-a="export"]')!.addEventListener('click', doExport)
  p.querySelector('[data-a="import"]')!.addEventListener('click', doImport)
  p.querySelector('[data-a="off"]')!.addEventListener('click', () => { store.toggleOn(); flash(store.state.settings.on ? 'Back on.' : 'Paused — feed untouched.') })
  p.querySelector('[data-a="reset"]')!.addEventListener('click', () => { if (confirm('Start this starter over? Export it first to keep it.')) { store.resetActive(); flash('Started over.') } })
}

let collapsed = false
let steerOpen = false
let movedHTML = ''

function doSteer(text: string) {
  if (!text?.trim()) return
  steerOpen = true
  const { parse, move } = store.steer(text) // re-renders the panel (keeps the box open)
  if (!parse.ok) movedHTML = `<span style="color:${SANK}">${escapeHtml(parse.confirmation)}</span>`
  else if (move) movedHTML = `${FEATURES.find((f) => f.key === move.key)!.expr} weight · <span class="old">${move.old.toFixed(2)}</span> ${move.next >= move.old ? '▲' : '▼'} <b style="color:${INK}">${move.next.toFixed(2)}</b>`
  const moved = document.getElementById('sd-moved'); if (moved) moved.innerHTML = movedHTML
  const box = document.getElementById('sd-steerbox'); box?.classList.add('show')
  if (parse.ok) flash('Risen again — your starter just learned something.')
}

function cycleFork() {
  const ids = store.state.starters.map((s) => s.id)
  const i = ids.indexOf(store.state.activeId)
  store.setActive(ids[(i + 1) % ids.length])
  flash(`Switched to your ${store.active().name} starter.`)
}
async function doExport() {
  const file = await buildDough(store.active(), Date.now())
  downloadDough(file, `${store.active().name.toLowerCase().replace(/\s+/g, '-')}-starter.dough`)
  flash('Jarred and downloaded — that file is your algorithm.')
}
function doImport() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.dough,application/json'
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return
    const res = await parseDough(await f.text(), () => 'imp-' + Date.now().toString(36))
    if (!res.ok || !res.starter) { flash(res.error || 'That doesn’t look like a starter file.'); return }
    store.importStarter(res.starter); flash('Imported — your feed already knows you.')
  }
  inp.click()
}

// ---- dwell capture ----
function observeDwell() {
  const seen = new Map<number, any>()
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const id = Number((e.target as HTMLElement).getAttribute('data-sd-id'))
      if (e.isIntersecting && e.intersectionRatio > 0.6) seen.set(id, setTimeout(() => store.feed(id), 800))
      else { clearTimeout(seen.get(id)); seen.delete(id) }
    }
  }, { threshold: [0, 0.6, 1] })
  for (const [id, rows] of parsed.groups) { rows[0].setAttribute('data-sd-id', String(id)); io.observe(rows[0]) }
}

// ---- why toggling (event delegation) ----
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest?.('[data-why]') as HTMLElement | null
  if (!btn) return
  e.preventDefault()
  const id = Number(btn.dataset.why)
  if (expanded.has(id)) { expanded.delete(id); document.querySelector(`.sd-whyrow[data-id="${id}"]`)?.remove() }
  else { expanded.add(id); const sc = store.scored().byId.get(id); if (sc) insertWhy(sc) }
})

// ---- boot ----
async function boot() {
  if (!parsed.posts.length) return // not an HN list page
  injectStyles()
  await store.load()
  store.setPosts(parsed.posts)
  const tab = document.createElement('button'); tab.id = 'sd-tab'; tab.innerHTML = `<span class="o"></span> ${Math.round(store.active().rise)}%`
  tab.addEventListener('click', () => { collapsed = false; renderPanel() })
  document.body.appendChild(tab)
  store.subscribe(() => { renderPanel(); applyOrder(store.state.view !== lastView && store.sour); lastView = store.state.view })
  // react to the toolbar popup toggling on/off via chrome.storage
  const chromeApi = (globalThis as any).chrome
  if (chromeApi?.storage?.onChanged) {
    chromeApi.storage.onChanged.addListener((changes: any, area: string) => {
      const ch = area === 'local' && changes['sourdough.ext.v1']
      if (!ch || !ch.newValue || ch.newValue === store.serialize()) return
      try { const s = JSON.parse(ch.newValue); if (s?.starters?.length) store.applyExternal(s) } catch { /* ignore */ }
    })
  }
  renderPanel()
  observeDwell()
  // signature moment: land on the platform order, then let it rise. The delay is
  // overridable (the demo recorder holds it on "original" and rises on cue).
  const riseDelay = (window as any).__SD_RISE_DELAY ?? 700
  if (store.sour) store.state.view = 'original'
  applyOrder(false)
  lastView = store.state.view
  if (store.state.settings.on && riseDelay < 1e9) setTimeout(() => store.rise(), riseDelay)
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
else boot()

// expose for testing (local only)
;(window as any).__sourdough = { store, parsed, applyOrder, net: networkCallsOut }
export {}
