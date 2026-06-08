/* ============================================================
   SOURDOUGH · Feed (S3 money shot + S4 why) — the re-rank in context
   ============================================================ */
import { el, clear } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { SNAPSHOT } from '../data/snapshot'
import type { Scored } from '../engine/types'
import { flipReorder, type FlipItem } from './flip'
import { toast } from './toast'
import { renderWhyCard } from './why'

class FeedController {
  list!: HTMLElement
  private rows = new Map<number, HTMLElement>()
  private expanded = new Set<number>()
  private lastActive = ''
  private lastView: 'original' | 'sourdough' = 'original'
  private lastScoreSig = ''
  private dirty = false
  private observer?: IntersectionObserver

  mount(): HTMLElement {
    const hn = el('div', { class: 'hn' })
    hn.innerHTML = `
      <div class="hnbar">
        <span class="ylogo">Y</span><b>Hacker News</b>
        <span class="nav">
          <a>new</a> | <a>past</a> | <a>comments</a> | <a>ask</a> | <a>show</a> | <a>jobs</a> | <a>submit</a>
        </span>
        <span class="me">tanhanwei (1240)</span>
      </div>`
    const listwrap = el('div', { class: 'listwrap' })
    const left = el('div', { class: 'list', id: 'sd-list' })
    this.list = left
    listwrap.append(left)
    hn.append(listwrap)

    this.lastActive = store.state.activeId
    this.lastView = store.state.view
    this.build()

    store.subscribe(() => this.onChange())
    return hn
  }

  private scoredArr(): Scored[] {
    return store.scored().scored
  }
  private byId() {
    return store.scored().byId
  }

  private build() {
    clear(this.list)
    this.rows.clear()
    const order = this.currentOrder()
    for (const sc of order) {
      const row = this.makeRow(sc)
      this.rows.set(sc.post.id, row)
      this.list.append(row)
      if (this.expanded.has(sc.post.id)) this.list.append(this.makeWhy(sc))
    }
    this.list.append(this.moreRow())
    this.lastScoreSig = this.scoreSig()
    this.observeRows()
  }

  private currentOrder(): Scored[] {
    const sour = store.state.view === 'sourdough' && store.state.settings.on
    const arr = this.scoredArr()
    if (sour) return [...arr].sort((a, b) => a.newRank - b.newRank)
    return [...arr].sort((a, b) => a.post.originalRank - b.post.originalRank)
  }

  private makeRow(sc: Scored): HTMLElement {
    const row = el('div', { class: 'row', dataset: { id: String(sc.post.id) } })
    this.paintRow(row, sc)
    return row
  }

  private paintRow(row: HTMLElement, sc: Scored) {
    const sour = store.state.view === 'sourdough' && store.state.settings.on
    const p = sc.post
    const rank = sour ? sc.newRank : p.originalRank
    row.classList.toggle('risen', sour && sc.direction === 'rose')
    row.classList.toggle('rsank', sour && sc.direction === 'sank')
    const stamp =
      sour && sc.direction !== 'flat'
        ? `<div class="stamp"><span class="sd-why sd-why--${sc.direction === 'rose' ? 'rose' : 'sank'}">` +
          `<span class="g">${sc.direction === 'rose' ? '▲ Rose' : '▼ Sank'} ${sc.delta >= 0 ? '+' : '−'}${Math.abs(sc.delta)}</span> ` +
          `${reasonText(sc)}</span>` +
          `<button class="whybtn" data-why="${p.id}">Why this?</button></div>`
        : sour
        ? `<div class="stamp"><button class="whybtn" data-why="${p.id}">Why this?</button></div>`
        : ''
    const delta =
      sour && sc.direction !== 'flat'
        ? `<span class="delta ${sc.direction === 'rose' ? 'up' : 'dn'}">${sc.direction === 'rose' ? '▲' : '▼'}${sc.delta >= 0 ? '+' : '−'}${Math.abs(sc.delta)}</span>`
        : ''
    row.innerHTML = `
      <div class="rank">${rank}.</div><div class="tri">▲</div>
      <div class="main">
        <div class="tit"><a>${escapeHtml(p.title)}</a> <span class="dom">(${p.domain})</span></div>
        <div class="sub">${p.points} points by ${p.author} ${p.ageHours} hours ago | hide | ${p.comments} comments</div>
        ${stamp}
      </div>${delta}`
    row.querySelector<HTMLButtonElement>('.whybtn')?.addEventListener('click', () => this.toggleWhy(p.id))
  }

  private moreRow(): HTMLElement {
    const m = el('div', { class: 'morerow' })
    const sour = store.state.view === 'sourdough' && store.state.settings.on
    m.innerHTML = sour
      ? `<span class="n mono"><span class="ar">↑</span> ${SNAPSHOT.length} posts</span> on this page re-ranked — your taste up top, the noise down low.`
      : `<span class="n mono">${SNAPSHOT.length} posts</span> as the site serves them. Tap <b style="color:var(--accent-press)">Let it rise</b> to make this feed yours.`
    return m
  }

  // ---- why (S4) ----
  private toggleWhy(id: number) {
    if (this.expanded.has(id)) this.expanded.delete(id)
    else this.expanded.add(id)
    const row = this.rows.get(id)
    if (!row) return
    const next = row.nextElementSibling
    if (next && next.classList.contains('whycard')) next.remove()
    else {
      const sc = this.byId().get(id)!
      row.after(this.makeWhy(sc))
    }
  }
  private makeWhy(sc: Scored): HTMLElement {
    return renderWhyCard(sc, {
      onFeedback: (y) => {
        const wc = store.learnCard(sc.post.id, y)
        toast(y ? 'Got it — your starter just learned that.' : 'Noted — I’ll weigh this less.', {
          icon: icon('sparkle', 15),
        })
        if (wc) {
          // re-rank in place so the feedback is felt
          store.setView('sourdough')
        }
      },
      onMute: (key) => {
        store.muteFeatureForCard(sc.post.id, key)
        toast('Signal muted. I’ll stop weighing that one.', { icon: icon('check', 15) })
      },
    })
  }

  // ---- change handling ----
  private scoreSig(): string {
    const a = store.active()
    return a.id + ':' + JSON.stringify(a.weights) + ':' + a.taste[0] + ':' + a.prototypes.length
  }
  /** Called by the router when the feed route is (re)shown — rebuild if the
   *  starter/view drifted while we were on another route. */
  ensureCurrent() {
    if (this.dirty || this.scoreSig() !== this.lastScoreSig || store.state.activeId !== this.lastActive) {
      this.expanded.clear()
      this.lastActive = store.state.activeId
      this.lastView = store.state.view
      this.dirty = false
      this.build()
    }
  }

  private onChange() {
    if (!this.list?.isConnected) { this.dirty = true; return }
    const activeChanged = store.state.activeId !== this.lastActive
    const viewChanged = store.state.view !== this.lastView
    const scoreChanged = this.scoreSig() !== this.lastScoreSig
    this.lastActive = store.state.activeId
    this.lastView = store.state.view

    if (activeChanged) {
      this.expanded.clear()
      this.build()
      return
    }
    const sour = store.state.view === 'sourdough' && store.state.settings.on
    if (viewChanged || (sour && scoreChanged)) {
      this.applyView(sour)
    } else if (scoreChanged) {
      // original view, weights changed — just repaint (no reorder)
      this.repaintAll()
    }
    this.lastScoreSig = this.scoreSig()
  }

  private repaintAll() {
    for (const sc of this.scoredArr()) {
      const row = this.rows.get(sc.post.id)
      if (row) this.paintRow(row, sc)
    }
  }

  /** Animated reorder to the current view (the money shot). */
  private applyView(animated: boolean) {
    // collapse any open why-cards during the move
    for (const wc of Array.from(this.list.querySelectorAll('.whycard'))) wc.remove()
    const order = this.currentOrder()
    const items: FlipItem[] = order.map((sc) => {
      const row = this.rows.get(sc.post.id)!
      return { id: sc.post.id, node: row, rose: false, sank: false }
    })
    // repaint content first so stamps/classes reflect the destination
    for (const sc of order) this.paintRow(this.rows.get(sc.post.id)!, sc)
    // recompute rose/sank for the glow choreography
    const sour = store.state.view === 'sourdough' && store.state.settings.on
    items.forEach((it) => {
      const sc = this.byId().get(it.id)!
      it.rose = sour && sc.direction === 'rose'
      it.sank = sour && sc.direction === 'sank'
    })
    const more = this.list.querySelector('.morerow')
    flipReorder(this.list, items, !store.state.settings.motion || !animated).then(() => {
      // restore expanded why-cards
      for (const id of this.expanded) {
        const row = this.rows.get(id)
        const sc = this.byId().get(id)
        if (row && sc) row.after(this.makeWhy(sc))
      }
    })
    if (more) this.list.append(more)
    // refresh the summary line
    const oldMore = this.list.querySelector('.morerow')
    if (oldMore) oldMore.replaceWith(this.moreRow())
  }

  // ---- feed-by-browsing (IntersectionObserver) ----
  private observeRows() {
    this.observer?.disconnect()
    const seen = new Map<number, number>()
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = Number((e.target as HTMLElement).dataset.id)
          if (e.isIntersecting && e.intersectionRatio > 0.6) {
            const t = window.setTimeout(() => store.feed(id), 700)
            seen.set(id, t)
          } else {
            const t = seen.get(id)
            if (t) { clearTimeout(t); seen.delete(id) }
          }
        }
      },
      { threshold: [0, 0.6, 1] },
    )
    for (const row of this.rows.values()) this.observer.observe(row)
  }
}

function reasonText(sc: Scored): string {
  // the part after the "▲ Rose +N · "
  const idx = sc.verdict.indexOf('· ')
  return idx >= 0 ? escapeHtml(sc.verdict.slice(idx + 2)) : ''
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}

export const feed = new FeedController()
export function mountFeed(): HTMLElement {
  return feed.mount()
}
