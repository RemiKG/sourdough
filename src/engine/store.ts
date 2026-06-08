/* ============================================================
   SOURDOUGH · Store  (single source of truth, framework-free)
   ------------------------------------------------------------
   Holds every starter (fork), the active one, settings, and view state.
   Persists to localStorage only — there is no server to sync to. A tiny pub/sub
   lets each surface re-render on change. The ranker is pure; the store owns the
   mutable starter objects and re-scores on demand.
   ============================================================ */
import { SNAPSHOT } from '../data/snapshot'
import {
  makeEveryday, makeWork, makeSunday, makeFresh, clearStarter, scoreAll, learn, applyRules,
  type ScoreResult, type WeightChange,
} from './ranker'
import type { Starter, Rule, FeatureKey } from './types'
import { parseSteer } from './steer'

export type Theme = 'cream' | 'system' | 'dim'
export interface Settings {
  on: boolean
  dnd: boolean
  motion: boolean
  theme: Theme
  signals: { dwell: boolean; scrollpast: boolean; expand: boolean; commentVelocity: boolean }
}
export interface AppState {
  starters: Starter[]
  activeId: string
  settings: Settings
  view: 'original' | 'sourdough'
  everRisen: boolean
  welcomed: boolean
}

const KEY = 'sourdough.state.v1'

function defaultState(): AppState {
  const starters = [makeEveryday(), makeWork(), makeSunday()]
  return {
    starters,
    activeId: 'everyday',
    settings: {
      on: true, dnd: false, motion: true, theme: 'cream',
      signals: { dwell: true, scrollpast: true, expand: true, commentVelocity: false },
    },
    view: 'original',
    everRisen: false,
    welcomed: false,
  }
}

class Store {
  state: AppState
  private listeners = new Set<() => void>()
  private scoreCacheId = ''
  private scoreCache?: ScoreResult

  constructor() {
    this.state = this.load() ?? defaultState()
  }

  // ---- persistence ----
  private load(): AppState | null {
    try {
      const raw = localStorage.getItem(KEY)
      if (!raw) return null
      const s = JSON.parse(raw) as AppState
      if (!s.starters?.length) return null
      return s
    } catch {
      return null
    }
  }
  persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state))
    } catch {
      /* storage full / blocked — the app still works in-memory */
    }
  }

  private tickers = new Set<() => void>()
  private persistTimer: number | undefined

  // ---- pub/sub ----
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  emit() {
    this.persist()
    this.listeners.forEach((l) => l())
  }
  /** Lightweight counter updates (browsing) — targeted DOM refresh, no rebuild. */
  onTick(fn: () => void): () => void {
    this.tickers.add(fn)
    return () => this.tickers.delete(fn)
  }
  emitTick() {
    clearTimeout(this.persistTimer)
    this.persistTimer = window.setTimeout(() => this.persist(), 600)
    this.tickers.forEach((l) => l())
  }

  // ---- derived ----
  active(): Starter {
    return this.state.starters.find((s) => s.id === this.state.activeId) ?? this.state.starters[0]
  }
  scored(): ScoreResult {
    const a = this.active()
    const sig = a.id + ':' + JSON.stringify(a.weights) + ':' + a.taste[0] + ':' + a.prototypes.length + ':' + a.signals
    if (this.scoreCacheId !== sig || !this.scoreCache) {
      this.scoreCache = scoreAll(a)
      this.scoreCacheId = sig
    }
    return this.scoreCache
  }
  private invalidate() {
    this.scoreCacheId = ''
  }

  // ---- mutations ----
  setView(v: AppState['view']) {
    this.state.view = v
    this.emit()
  }
  rise() {
    // the dramatic re-rank: switch to your order (FLIP handled by the view)
    this.state.view = 'sourdough'
    this.state.everRisen = true
    this.emit()
  }
  setActive(id: string) {
    if (!this.state.starters.find((s) => s.id === id)) return
    this.state.activeId = id
    this.invalidate()
    this.emit()
  }
  toggleOn() {
    this.state.settings.on = !this.state.settings.on
    if (!this.state.settings.on) this.state.view = 'original'
    this.emit()
  }
  setOn(v: boolean) {
    this.state.settings.on = v
    if (!v) this.state.view = 'original'
    this.emit()
  }
  toggleDnd() {
    this.state.settings.dnd = !this.state.settings.dnd
    this.emit()
  }
  setMotion(v: boolean) {
    this.state.settings.motion = v
    this.emit()
  }
  setTheme(t: Theme) {
    this.state.settings.theme = t
    this.emit()
  }
  toggleSignal(k: keyof Settings['signals']) {
    this.state.settings.signals[k] = !this.state.settings.signals[k]
    this.emit()
  }
  setWelcomed() {
    this.state.welcomed = true
    this.emit()
  }

  /** Browsing feeds the starter: signals climb, rise warms a touch. No reorder. */
  feed(postId: number, n = 1): boolean {
    const a = this.active()
    if (!this.state.settings.on) return false
    if (a.tasted.includes(postId)) return false
    a.tasted.push(postId)
    a.signals += n
    if (a.rise < 100) a.rise = Math.min(100, a.rise + 0.15)
    this.emitTick()
    return true
  }

  /** Per-card feedback (S4): a real SGD step. Returns the weight that moved. */
  learnCard(postId: number, y: 0 | 1, strength = 2): WeightChange | null {
    const a = this.active()
    const post = SNAPSHOT.find((p) => p.id === postId)
    if (!post) return null
    const wc = learn(a, post, y, strength)
    a.signals += 1
    a.rise = Math.min(100, a.rise + 0.4)
    this.invalidate()
    this.emit()
    return wc
  }

  muteFeatureForCard(_postId: number, key: FeatureKey) {
    const a = this.active()
    a.weights[key] = key === 'comment_velocity' ? 0 : Math.max(0, a.weights[key] * 0.4)
    this.invalidate()
    this.emit()
  }

  /** Steer: parse free text → rules → nudge a weight. Returns parse + move. */
  steer(text: string): { parse: ReturnType<typeof parseSteer>; move: WeightChange | null } {
    const parse = parseSteer(text)
    if (!parse.ok) return { parse, move: null }
    const a = this.active()
    const move = applyRules(a, parse.rules)
    a.signals += parse.rules.length
    a.rise = Math.min(100, a.rise + 1.2)
    this.state.view = 'sourdough'
    this.state.everRisen = true
    this.invalidate()
    this.emit()
    return { parse, move }
  }

  setWeight(key: FeatureKey, value: number) {
    this.active().weights[key] = value
    this.invalidate()
    this.emit()
  }

  // ---- forks ----
  addFork(name: string, tag: string, fromId?: string): Starter {
    const from = fromId ? this.state.starters.find((s) => s.id === fromId) : undefined
    const fork = makeFresh(name, tag, from)
    this.state.starters.push(fork)
    this.state.activeId = fork.id
    this.invalidate()
    this.emit()
    return fork
  }
  removeFork(id: string): Starter | null {
    const idx = this.state.starters.findIndex((s) => s.id === id)
    if (idx < 0 || this.state.starters.length <= 1) return null
    const [removed] = this.state.starters.splice(idx, 1)
    if (this.state.activeId === id) this.state.activeId = this.state.starters[0].id
    this.invalidate()
    this.emit()
    return removed
  }
  renameFork(id: string, name: string, tag?: string) {
    const s = this.state.starters.find((x) => x.id === id)
    if (!s) return
    s.name = name
    if (tag !== undefined) s.tag = tag
    this.emit()
  }
  importStarter(s: Starter, replaceId?: string) {
    if (replaceId) {
      const idx = this.state.starters.findIndex((x) => x.id === replaceId)
      if (idx >= 0) {
        s.id = replaceId
        this.state.starters[idx] = s
      } else this.state.starters.push(s)
    } else {
      this.state.starters.push(s)
    }
    this.state.activeId = s.id
    this.invalidate()
    this.emit()
  }
  resetActive() {
    clearStarter(this.active())
    this.state.view = 'original'
    this.state.everRisen = false
    this.invalidate()
    this.emit()
  }
}

export const store = new Store()
export type { Starter, Rule, WeightChange }
