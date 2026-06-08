/* ============================================================
   SOURDOUGH · S4 — "why this rose / sank" (glass, not black box)
   SHAP-style bars that reconcile: baseline 0.50 + Σ(contributions) = score.
   ============================================================ */
import { el } from './dom'
import { icon } from './icons'
import { topDrivers } from '../engine/ranker'
import type { Scored, FeatureKey, Contribution } from '../engine/types'

interface WhyHandlers {
  onFeedback: (y: 0 | 1) => void
  onMute: (key: FeatureKey) => void
}

function sign(n: number): string {
  return (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(2)
}

export function renderWhyCard(sc: Scored, h: WhyHandlers): HTMLElement {
  const drivers = topDrivers(sc, 5)
  const maxAbs = Math.max(...drivers.map((d) => Math.abs(d.value)), 0.001)
  const rose = sc.direction !== 'sank'
  const p = sc.post
  const dom = drivers.find((d) => d.key !== 'other')!

  const card = el('div', { class: 'whycard' })
  card.innerHTML = `
    <div class="wc-top">
      <div class="post" style="font-size:15px;font-weight:700;color:var(--ink);line-height:1.35">${escapeHtml(p.title)}</div>
      <div class="meta" style="font-size:12px;color:var(--ink-faint);margin-top:4px">${p.domain} · ${p.points} points · ${p.comments} comments</div>
      <div class="wc-rank" style="margin-top:12px">
        <span class="rankbadge">now #${sc.newRank} <span class="was">was #${p.originalRank}</span></span>
        <span class="verdict ${rose ? '' : 'dn'}">${rose ? '▲ Rose' : '▼ Sank'} ${sc.delta >= 0 ? '+' : '−'}${Math.abs(sc.delta)} — ${rose ? 'your kind of post' : 'you bounce off these'}</span>
      </div>
    </div>
    <div class="wc-body">
      <div class="sect">what moved it · top drivers</div>
      <div class="axis"><span>▼ pulled down</span><span>pushed up ▲</span></div>
      ${drivers.map((d) => contribRow(d, maxAbs)).join('')}
      <div class="identity">
        <span><b>0.50</b> baseline <span style="color:var(--ink-faint)">(typical post)</span></span>
        <span>${sc.displayScore - 0.5 >= 0 ? '+' : '−'} <b>${Math.abs(sc.displayScore - 0.5).toFixed(2)}</b> your signals</span>
        <span class="eq">= <span class="sc">${sc.displayScore.toFixed(2)}</span> score → #${sc.newRank}</span>
      </div>
      <div class="cf">
        ${icon('clock', 18, { stroke: '#C2842A' })}
        <div><b>What-if:</b> ${escapeHtml(sc.counterfactual)}</div>
      </div>
      <div class="feedback">
        <div class="q">Did your starter get this right?</div>
        <div class="fbrow">
          <button class="sd-btn sd-btn--sm sd-btn--primary" data-fb="1">More like this</button>
          <button class="sd-btn sd-btn--sm" data-fb="0">Less like this</button>
          <button class="sd-btn sd-btn--sm" data-mute="${dom.key}">Ignore “${dom.label}”</button>
          <span style="flex:1"></span>
          <span class="conf">confidence: ${sc.confidence}</span>
        </div>
      </div>
    </div>`

  card.querySelector<HTMLButtonElement>('[data-fb="1"]')!.addEventListener('click', () => h.onFeedback(1))
  card.querySelector<HTMLButtonElement>('[data-fb="0"]')!.addEventListener('click', () => h.onFeedback(0))
  card.querySelector<HTMLButtonElement>('[data-mute]')!.addEventListener('click', () => h.onMute(dom.key as FeatureKey))
  return card
}

function contribRow(d: Contribution, maxAbs: number): string {
  const up = d.value >= 0
  const w = Math.max(4, (Math.abs(d.value) / maxAbs) * 46)
  const bar = up
    ? `<span class="bar up" style="width:${w}%${d.key === 'other' ? ';background:#E7D4AC' : ''}"></span>`
    : `<span class="bar down" style="width:${w}%"></span>`
  const labStyle = d.key === 'other' ? ' style="color:var(--ink-faint)"' : ''
  return `<div class="sd-contrib">
      <span class="lab"${labStyle}>${d.label}</span>
      <span class="track"><span class="mid"></span>${bar}</span>
      <span class="val ${up ? 'up' : 'down'}">${sign(d.value)}</span>
    </div>`
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
