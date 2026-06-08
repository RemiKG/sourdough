/* ============================================================
   SOURDOUGH · S5 — Steer + the moving weight (the one live-AI moment)
   Your words → taste-rules (on-device) → a real scorer weight slides → re-rank.
   ============================================================ */
import { el, asset, prefersReducedMotion } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { GLASS_KEYS, FEATURES, type FeatureKey } from '../engine/types'
import { toast } from './toast'

export function openSteer() {
  import('./app').then(({ app }) => {
    const card = build()
    app.openOverlay(card)
  })
}

function build(): HTMLElement {
  const a = store.active()
  const wrap = el('div', { class: 'steerwrap' })
  wrap.innerHTML = `
    <div class="head">
      <span class="sd-eyebrow">steer by talking — the one live-AI moment</span>
      <h1>Don’t like where it’s heading? Just tell it.</h1>
      <p>Your words are parsed into taste-rules on your own device. Then watch a real scorer weight move — that’s learning you can see, not a guess.</p>
    </div>
    <div class="st-panel">
      <div class="st-top">
        <span class="t">Steer · ${a.name} starter</span>
        <span class="ondev">${icon('shield', 12)} parsed on-device · nothing sent</span>
      </div>
      <div class="st-chat" id="st-chat">
        <div class="st-turn">
          <img src="${asset('art/mascot/' + (a.rise >= 90 ? 'mascot-beaming.svg' : 'mascot-rising.svg'))}" alt="">
          <div class="sd-bubble sd-bubble--starter">Tell me what you want more — or less — of. I’ll turn it into rules and move a real weight, then re-rank this page.</div>
        </div>
      </div>
      <div class="st-inbar">
        <input id="st-input" placeholder='Tell your starter what you want — e.g. "less doomscroll, more long-form cooking"' autocomplete="off">
        <button class="sd-btn sd-btn--primary" id="st-send">Send</button>
      </div>
    </div>
    <div class="weightwrap">
      <div class="wtitle">
        <span class="sd-eyebrow">the glass box · how your score is built</span>
        <span class="sd-pill sd-pill--ok"><span class="sd-dot"></span> live</span>
      </div>
      <div class="sd-weights" id="st-weights">${weightsHTML(a.weights)}</div>
      <div id="st-moved"></div>
      <div id="st-result"></div>
    </div>`

  const input = wrap.querySelector<HTMLInputElement>('#st-input')!
  const send = () => doSteer(wrap, input.value)
  wrap.querySelector('#st-send')!.addEventListener('click', send)
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send() })
  return wrap
}

function weightsHTML(w: Record<string, number>, changed?: FeatureKey): string {
  const span = (k: FeatureKey) => {
    const label = FEATURES.find((f) => f.key === k)!.expr
    const cls = k === changed ? 'chg' : 'w'
    return `${label} <span class="op">×</span> <span class="${cls}" data-wk="${k}">${w[k].toFixed(2)}</span>`
  }
  const [k0, k1, k2, k3, k4, k5] = GLASS_KEYS
  return `<span class="k">score</span> <span class="op">=</span><br>
    &nbsp;&nbsp;${span(k0)} <span class="op">+</span> ${span(k1)}<br>
    &nbsp;&nbsp;<span class="op">+</span> ${span(k2)} <span class="op">+</span> ${span(k3)}<br>
    &nbsp;&nbsp;<span class="op">+</span> ${span(k4)} <span class="op">+</span> ${span(k5)}
    <hr class="rule">
    <span class="tot" id="st-tot">→ score ranks ${30} posts on this page</span>`
}

function doSteer(wrap: HTMLElement, text: string) {
  if (!text.trim()) return
  const chat = wrap.querySelector('#st-chat')!
  const input = wrap.querySelector<HTMLInputElement>('#st-input')!

  chat.append(bubble('user', escapeHtml(text)))
  input.value = ''

  const before = { ...store.active().weights }
  const { parse, move } = store.steer(text)

  // starter confirmation bubble
  const starter = el('div', { class: 'st-turn' })
  starter.innerHTML = `<img src="${asset('art/mascot/mascot-rising.svg')}" alt="">`
  const b = el('div', { class: 'sd-bubble sd-bubble--starter' })
  if (parse.ok) {
    b.innerHTML =
      escapeHtml(parse.confirmation.split(':')[0]) +
      `: ${escapeHtml(parse.confirmation.split(':').slice(1).join(':').replace(/Watch.*$/, '').trim())}` +
      `<div class="st-rules">${parse.rules.map((r) => `<span class="sd-chip ${r.dir === 'down' ? 'sd-chip--sank' : 'sd-chip--active'}">${r.label}</span>`).join('')}</div>` +
      (move ? `<div class="st-said">Watch <b>${FEATURES.find((f) => f.key === move.key)!.label}</b>’s weight ${move.next >= move.old ? 'climb' : 'ease'} below — then I’ll re-rank this page.</div>` : '')
  } else {
    b.innerHTML = escapeHtml(parse.confirmation)
  }
  starter.append(b)
  chat.append(starter)
  chat.scrollTop = chat.scrollHeight

  if (!parse.ok) return

  // re-render the glass box with the changed weight highlighted + digit-roll
  const weightsEl = wrap.querySelector('#st-weights')!
  weightsEl.innerHTML = weightsHTML(store.active().weights, move?.key)
  if (move) {
    const cell = weightsEl.querySelector<HTMLElement>(`[data-wk="${move.key}"]`)!
    rollNumber(cell, before[move.key], move.next)
    // the "just moved" readout
    wrap.querySelector('#st-moved')!.innerHTML = `
      <div class="moved">
        <span class="lab">${FEATURES.find((f) => f.key === move.key)!.expr} weight · just moved</span>
        <span class="num"><span class="old">${move.old.toFixed(2)}</span> &nbsp;${move.next >= move.old ? '▲' : '▼'}&nbsp; <span class="new">${move.next.toFixed(2)}</span></span>
      </div>`
  }
  // result pill
  const { scored } = store.scored()
  const rose = scored.filter((s) => s.direction === 'rose').length
  const sank = scored.filter((s) => s.direction === 'sank').length
  wrap.querySelector('#st-result')!.innerHTML = `
    <div class="resultpill">feed re-ranked &nbsp;·&nbsp; <b>${rose} rose <span class="up">▲</span></b> &nbsp; <b>${sank} sank <span class="dn">▼</span></b> &nbsp;·&nbsp; 12ms</div>`
  const tot = wrap.querySelector('#st-tot')
  if (tot) tot.textContent = '→ re-ranked 30 posts to match your taste'

  if (!store.state.settings.dnd) toast('Risen again. Your starter just learned something.', { icon: icon('sparkle', 15) })
}

function bubble(kind: 'user' | 'starter', html: string): HTMLElement {
  const turn = el('div', { class: 'st-turn' + (kind === 'user' ? ' me' : '') })
  turn.innerHTML = `<div class="sd-bubble sd-bubble--${kind}">${html}</div>`
  return turn
}

function rollNumber(elm: HTMLElement, from: number, to: number) {
  if (prefersReducedMotion() || !store.state.settings.motion) {
    elm.textContent = to.toFixed(2)
    return
  }
  const start = performance.now()
  const dur = 320
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / dur)
    const e = 1 - Math.pow(1 - t, 3)
    elm.textContent = (from + (to - from) * e).toFixed(2)
    if (t < 1) requestAnimationFrame(tick)
    else elm.textContent = to.toFixed(2)
  }
  requestAnimationFrame(tick)
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
