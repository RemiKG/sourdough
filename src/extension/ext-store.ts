/* ============================================================
   SOURDOUGH · extension state controller
   ------------------------------------------------------------
   The same starter model as the web app, but scoring the LIVE page's posts and
   persisting to chrome.storage.local (localStorage fallback). Reuses the engine
   wholesale — only the post set is different.
   ============================================================ */
import {
  makeEveryday, makeWork, makeSunday, makeFresh, clearStarter, scoreAll, learn, applyRules,
  type ScoreResult, type WeightChange,
} from '../engine/ranker'
import { parseSteer } from '../engine/steer'
import type { Starter, FeatureKey } from '../engine/types'
import type { LivePost } from './hn-adapter'

const chromeApi = (globalThis as any).chrome
const hasChromeStore = !!(chromeApi && chromeApi.storage && chromeApi.storage.local)
const KEY = 'sourdough.ext.v1'

export interface ExtSettings { on: boolean; dnd: boolean; motion: boolean }
export interface ExtState {
  starters: Starter[]
  activeId: string
  settings: ExtSettings
  view: 'original' | 'sourdough'
}

function defaultState(): ExtState {
  return {
    starters: [makeEveryday(), makeWork(), makeSunday()],
    activeId: 'everyday',
    settings: { on: true, dnd: false, motion: true },
    view: 'sourdough', // re-rank on arrival — instant value
  }
}

async function loadRaw(): Promise<string | null> {
  if (hasChromeStore) {
    return new Promise((res) => chromeApi.storage.local.get(KEY, (r: any) => res(r?.[KEY] ?? null)))
  }
  try { return localStorage.getItem(KEY) } catch { return null }
}
function saveRaw(v: string) {
  if (hasChromeStore) { try { chromeApi.storage.local.set({ [KEY]: v }) } catch {} }
  else { try { localStorage.setItem(KEY, v) } catch {} }
}

export class ExtStore {
  state: ExtState = defaultState()
  private posts: LivePost[] = []
  private cache?: ScoreResult
  private cacheSig = ''
  private saveTimer: any
  private subs = new Set<() => void>()

  async load(): Promise<void> {
    const raw = await loadRaw()
    if (raw) {
      try {
        const s = JSON.parse(raw) as ExtState
        if (s?.starters?.length) this.state = s
      } catch { /* keep default */ }
    }
  }
  setPosts(posts: LivePost[]) { this.posts = posts; this.invalidate() }

  subscribe(fn: () => void) { this.subs.add(fn); return () => this.subs.delete(fn) }
  private emit() { this.persist(); this.subs.forEach((f) => f()) }
  private persist() { clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => saveRaw(JSON.stringify(this.state)), 400) }

  active(): Starter { return this.state.starters.find((s) => s.id === this.state.activeId) ?? this.state.starters[0] }
  private invalidate() { this.cacheSig = '' }
  scored(): ScoreResult {
    const a = this.active()
    const sig = a.id + ':' + JSON.stringify(a.weights) + ':' + a.taste[0] + ':' + a.prototypes.length + ':' + this.posts.length
    if (sig !== this.cacheSig || !this.cache) { this.cache = scoreAll(a, this.posts); this.cacheSig = sig }
    return this.cache
  }
  get on() { return this.state.settings.on }
  get sour() { return this.state.view === 'sourdough' && this.state.settings.on }

  // ---- mutations ----
  rise() { this.state.view = 'sourdough'; this.emit() }
  setView(v: ExtState['view']) { this.state.view = v; this.emit() }
  toggleOn() { this.state.settings.on = !this.state.settings.on; if (!this.state.settings.on) this.state.view = 'original'; this.emit() }
  setOn(v: boolean) { this.state.settings.on = v; if (!v) this.state.view = 'original'; this.emit() }
  toggleDnd() { this.state.settings.dnd = !this.state.settings.dnd; this.emit() }
  setActive(id: string) { if (this.state.starters.find((s) => s.id === id)) { this.state.activeId = id; this.invalidate(); this.emit() } }
  /** Adopt a state written elsewhere (the toolbar popup) without re-persisting. */
  applyExternal(s: ExtState) { this.state = s; this.invalidate(); this.subs.forEach((f) => f()) }
  serialize() { return JSON.stringify(this.state) }

  /** Browsing feeds the starter (dwell). Returns true if it counted. */
  feed(postId: number): boolean {
    const a = this.active()
    if (!this.state.settings.on) return false
    if (!a.tasted) a.tasted = []
    if (a.tasted.includes(postId)) return false
    a.tasted.push(postId); a.signals += 1
    if (a.rise < 100) a.rise = Math.min(100, a.rise + 0.15)
    this.persist(); this.subs.forEach((f) => f())
    return true
  }
  learnCard(postId: number, y: 0 | 1): WeightChange | null {
    const a = this.active(); const post = this.posts.find((p) => p.id === postId)
    if (!post) return null
    const wc = learn(a, post, y, 2)
    a.signals += 1; a.rise = Math.min(100, a.rise + 0.4)
    this.invalidate(); this.emit()
    return wc
  }
  steer(text: string) {
    const parse = parseSteer(text)
    if (!parse.ok) return { parse, move: null as WeightChange | null }
    const a = this.active()
    const move = applyRules(a, parse.rules)
    a.signals += parse.rules.length; a.rise = Math.min(100, a.rise + 1.2)
    this.state.view = 'sourdough'
    this.invalidate(); this.emit()
    return { parse, move }
  }
  setWeight(k: FeatureKey, v: number) { this.active().weights[k] = v; this.invalidate(); this.emit() }
  addFork(name: string, tag: string, fromId?: string): Starter {
    const from = fromId ? this.state.starters.find((s) => s.id === fromId) : undefined
    const fork = makeFresh(name, tag, from)
    this.state.starters.push(fork); this.state.activeId = fork.id; this.invalidate(); this.emit()
    return fork
  }
  importStarter(s: Starter) { this.state.starters.push(s); this.state.activeId = s.id; this.invalidate(); this.emit() }
  resetActive() { clearStarter(this.active()); this.state.view = 'original'; this.invalidate(); this.emit() }
}
