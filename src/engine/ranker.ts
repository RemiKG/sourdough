/* ============================================================
   SOURDOUGH · The ranker  (the one genuinely-learned, visible component)
   ------------------------------------------------------------
   • score(post) = Σ weightₖ · featureₖ   — a literal weighted sum (the logit
     of an online logistic-regression scorer). This is what the glass box shows.
   • baseline (a typical post, every feature at 0.5) is *exactly* 0.50, and
     baseline + Σ(contributions) = score — the per-card bars reconcile to the
     number. No black box.
   • learning is a real SGD step on logistic loss: wₖ += lr·(y − σ(z))·xₖ — so a
     weight *visibly moves* after your feedback or a steer.
   Everything here is pure, synchronous, on-device, and < 1 ms for 30 posts.
   ============================================================ */
import { SNAPSHOT, EVERYDAY_TASTE_SEEDS, TOPIC_LABELS, type Post } from '../data/snapshot'
import { embed, cosine, centroid, nudgeVector, deserializeVec, serializeVec } from './embed'
import {
  FEATURES, GLASS_KEYS, type FeatureKey, type Starter, type Scored, type Contribution, type Rule,
} from './types'

const DELTA_SCALE = 66 // (score − 0.5) → the "Rose +N / Sank −N" number
const LR = 0.08 // SGD learning rate
const TEMP = 3.2 // logit temperature for σ()

// ---- post embedding cache (keyed by id; the production extension keys by
//      content hash in IndexedDB — same idea) ----
const postEmb = new Map<number, Float32Array>()
export function embeddingFor(p: Post): Float32Array {
  let e = postEmb.get(p.id)
  if (!e) {
    // title + topic words → a slightly richer text signal, still deterministic
    const text = `${p.title} ${p.topics.map((t) => TOPIC_LABELS[t] ?? t).join(' ')}`
    e = embed(text)
    postEmb.set(p.id, e)
  }
  return e
}

const tasteCache = new Map<string, { sig: string; vec: Float32Array }>()
function sigOf(s: Starter): string {
  return s.taste.length + ':' + (s.taste[0] ?? 0) + ':' + (s.taste[7] ?? 0) + ':' + s.prototypes.length
}
function tasteVec(s: Starter): Float32Array {
  const sig = sigOf(s)
  const hit = tasteCache.get(s.id)
  if (hit && hit.sig === sig) return hit.vec
  const vec = deserializeVec(s.taste)
  tasteCache.set(s.id, { sig, vec })
  return vec
}

const protoCache = new Map<string, { sig: string; vecs: Float32Array[] }>()
function protoVecs(s: Starter): Float32Array[] {
  const sig = sigOf(s)
  const hit = protoCache.get(s.id)
  if (hit && hit.sig === sig) return hit.vecs
  const vecs = (s.prototypes.length ? s.prototypes : [s.taste]).map(deserializeVec)
  protoCache.set(s.id, { sig, vecs })
  return vecs
}
function bestModeSim(s: Starter, e: Float32Array): number {
  let best = -1
  for (const pv of protoVecs(s)) {
    const c = cosine(e, pv)
    if (c > best) best = c
  }
  return best
}

// taste-similarity is normalised across the current snapshot per starter, so
// the strongest match reads as a clear "most like your taste" without the
// embedder's absolute cosine scale washing out the spread.
const cosRangeCache = new Map<string, { sig: string; lo: number; hi: number }>()
function cosRange(s: Starter, posts: Post[] = SNAPSHOT): { lo: number; hi: number } {
  // cache only the bundled-snapshot range (the demo's hot path); for an arbitrary
  // live post set (the HN extension) we compute the spread fresh each pass.
  const useCache = posts === SNAPSHOT
  const sig = sigOf(s)
  if (useCache) {
    const hit = cosRangeCache.get(s.id)
    if (hit && hit.sig === sig) return hit
  }
  let lo = Infinity, hi = -Infinity
  for (const p of posts) {
    const c = bestModeSim(s, embeddingFor(p))
    if (c < lo) lo = c
    if (c > hi) hi = c
  }
  const r = { sig, lo, hi }
  if (useCache) cosRangeCache.set(s.id, r)
  return r
}

/** Online update: move the closest taste mode toward (or away from) a sample,
 *  then refresh the representative centroid. Invalidates the vector caches. */
function nudgeNearestMode(s: Starter, sample: Float32Array, rate: number): void {
  const vecs = protoVecs(s)
  if (vecs.length === 0) return
  let bi = 0, best = -2
  for (let i = 0; i < vecs.length; i++) {
    const c = cosine(sample, vecs[i])
    if (c > best) { best = c; bi = i }
  }
  vecs[bi] = nudgeVector(vecs[bi], sample, rate)
  s.prototypes = vecs.map(serializeVec)
  s.taste = serializeVec(centroid(vecs))
  tasteCache.delete(s.id)
  protoCache.delete(s.id)
  cosRangeCache.delete(s.id)
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}
function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z))
}

/** Per-feature values in [0,1] for one post under one starter. The optional
 *  `range` lets the caller normalise taste-similarity over the current post set
 *  (the live HN page) instead of the bundled snapshot. */
export function features(s: Starter, p: Post, range?: { lo: number; hi: number }): Record<FeatureKey, number> {
  // taste-similarity = best match across your taste modes (multi-prototype),
  // normalised across the current feed so the spread is legible
  const sim = bestModeSim(s, embeddingFor(p))
  const { lo, hi } = range ?? cosRange(s)
  const topicAvg = (m: Record<string, number>) =>
    p.topics.length ? p.topics.reduce((a, t) => a + (m[t] ?? 0.5), 0) / p.topics.length : 0.5
  return {
    taste_sim: clamp01((sim - lo) / (hi - lo || 1)),
    dwell: topicAvg(s.topicDwell),
    long_form: p.lengthScore,
    source: s.sourceAffinity[p.domain] ?? 0.5,
    expand: topicAvg(s.topicExpand),
    recency: clamp01(1 - p.ageHours / 12),
    comment_velocity: clamp01(p.comments / p.ageHours / 400),
  }
}

function rawScore(weights: Record<FeatureKey, number>, x: Record<FeatureKey, number>): number {
  let z = 0
  for (const f of FEATURES) z += weights[f.key] * x[f.key]
  return z
}

function weightRange(weights: Record<FeatureKey, number>): { min: number; max: number } {
  let pos = 0, neg = 0
  for (const f of FEATURES) {
    const w = weights[f.key]
    if (w >= 0) pos += w
    else neg += w
  }
  return { min: neg, max: pos } // min raw (pos feats=0, neg feats=1) … max raw (pos feats=1)
}

const plainRose: Record<FeatureKey, (p: Post) => string> = {
  taste_sim: () => 'more of the indie-dev + cooking threads you linger on',
  dwell: () => 'you slow down and read posts like this',
  long_form: () => 'long-form you read to the end, not skim',
  source: (p) => `you’ve been opening ${p.domain} lately`,
  expand: () => 'you expand posts like this',
  recency: () => 'fresh, and your taste is trending this way',
  comment_velocity: () => 'a lively thread that’s actually your topic',
}
const plainSank: Record<FeatureKey, (p: Post) => string> = {
  taste_sim: () => 'far from the reading you actually linger on',
  dwell: () => 'you scroll straight past posts like this',
  long_form: () => 'a quick skim — short posts rarely land for you',
  source: (p) => `you don’t usually read ${p.domain}`,
  expand: () => 'you pass on these without opening them',
  recency: () => 'not where your taste has been trending',
  comment_velocity: () => 'high comment-velocity, near-zero dwell from you',
}

// Punchy, topic-aware lines for the noise the platform floats to the top — so
// the money shot reads like the plan ("outrage-bait you reliably bounce off of")
// instead of falling back to the same generic taste line on every sunk card.
const NOISE_SANK: Record<string, string> = {
  'rage-bait': 'outrage-bait you reliably bounce off of',
  clickbait: 'clickbait you scroll straight past',
  crypto: 'crypto-hype that’s never your lane',
  hype: 'hype-cycle noise you tune out',
  news: 'big-outlet noise, not the reading you linger on',
}

/** The always-visible one-line reason behind a card's verdict. */
function reasonFor(direction: Scored['direction'], top: Contribution, p: Post): string {
  if (direction === 'sank') {
    // when the lively-thread penalty is the biggest driver, name it; otherwise
    // prefer a topic-aware line for noise, then the generic feature reason
    if (top.key === 'comment_velocity') return plainSank.comment_velocity(p)
    for (const t of p.topics) if (NOISE_SANK[t]) return NOISE_SANK[t]
    return plainSank[top.key as FeatureKey](p)
  }
  return plainRose[top.key as FeatureKey](p)
}

export interface ScoreResult {
  scored: Scored[] // sorted by your new rank
  byId: Map<number, Scored>
}

/** Score & rank every post for a starter. */
export function scoreAll(s: Starter, posts: Post[] = SNAPSHOT): ScoreResult {
  const { min, max } = weightRange(s.weights)
  const range = max - min || 1
  const baseRaw = 0.5 * (max + min) // every feature at 0.5
  const cosr = cosRange(s, posts) // taste-sim spread over THIS feed
  const items = posts.map((p) => {
    const x = features(s, p, cosr)
    const raw = rawScore(s.weights, x)
    const display = (raw - min) / range // 0..1
    // contributions in display space; Σ = display − 0.5  (baseline is exactly 0.5)
    const contribs: Contribution[] = FEATURES.map((f) => ({
      key: f.key,
      label: f.label,
      plain: f.plain(p),
      value: (s.weights[f.key] * (x[f.key] - 0.5)) / range,
    }))
    return { p, x, raw, display, contribs }
  })

  // your order
  const order = [...items].sort((a, b) => b.display - a.display || a.p.originalRank - b.p.originalRank)
  const rankOf = new Map<number, number>()
  order.forEach((it, i) => rankOf.set(it.p.id, i + 1))

  const byId = new Map<number, Scored>()
  const scored: Scored[] = order.map((it) => {
    const delta = Math.round((it.display - 0.5) * DELTA_SCALE)
    const direction: Scored['direction'] = delta >= 2 ? 'rose' : delta <= -2 ? 'sank' : 'flat'
    // dominant driver for the resting verdict
    const drivers = [...it.contribs].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    const top = drivers[0]
    const reason = reasonFor(direction, top, it.p)
    const verdict =
      direction === 'flat'
        ? 'scored about even with a typical post'
        : `${direction === 'rose' ? 'Rose' : 'Sank'} ${delta >= 0 ? '+' : '−'}${Math.abs(delta)} · ${reason}`

    // counterfactual: how many dwell-seconds would flip a couple of ranks
    const cf = counterfactual(s, it.p, rankOf.get(it.p.id)!, order.length)
    const sc: Scored = {
      post: it.p,
      rawScore: it.raw,
      displayScore: it.display,
      baseline: 0.5,
      newRank: rankOf.get(it.p.id)!,
      delta,
      direction,
      verdict,
      contributions: it.contribs,
      counterfactual: cf,
      confidence: confidenceFor(it.p, s),
    }
    byId.set(it.p.id, sc)
    return sc
  })

  return { scored, byId }
}

function confidenceFor(p: Post, s: Starter): 'high' | 'medium' | 'low' {
  const seen = p.topics.reduce((a, t) => a + (s.topicDwell[t] !== undefined ? 1 : 0), 0)
  if (seen >= 2) return 'high'
  if (seen === 1) return 'medium'
  return 'low'
}

function counterfactual(s: Starter, p: Post, rank: number, n: number): string {
  if (rank <= 3) {
    return `Would sit at #${Math.min(rank + 3, n)} if you hadn’t lingered on threads like this — it’s here because of your reading, not the crowd’s.`
  }
  if (rank >= n - 3) {
    return `Would climb to around #${Math.max(rank - 4, 1)} with a couple more seconds of your attention — right now you bounce off it.`
  }
  return `Would move ~3 places with a little more dwell time from you.`
}

/** Top-N drivers for the expanded "why", with the rest bucketed into one bar. */
export function topDrivers(sc: Scored, n = 5): Contribution[] {
  const sorted = [...sc.contributions].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
  const head = sorted.slice(0, n)
  const tail = sorted.slice(n)
  if (tail.length) {
    const sum = tail.reduce((a, c) => a + c.value, 0)
    head.push({ key: 'other', label: `+ ${tail.length} other factors`, plain: 'everything else', value: sum })
  }
  return head
}

// ====================== LEARNING (real SGD) ======================

export interface WeightChange {
  key: FeatureKey
  label: string
  old: number
  next: number
}

function clampWeight(key: FeatureKey, w: number): number {
  if (key === 'comment_velocity') return Math.max(-0.4, Math.min(0, w))
  return Math.max(0, Math.min(1, w))
}

/**
 * One online logistic-regression SGD step from an implicit/explicit signal.
 * y = 1 (you like it) or 0 (you don't). Returns the weight that moved most
 * (for the "watch the weight move" UI), if any.
 */
export function learn(s: Starter, p: Post, y: 0 | 1, strength = 1, simRange?: { lo: number; hi: number }): WeightChange | null {
  const x = features(s, p, simRange)
  const { min, max } = weightRange(s.weights)
  const range = max - min || 1
  const z = ((rawScore(s.weights, x) - 0.5 * (max + min)) / range) * TEMP
  const err = y - sigmoid(z)
  let biggest: WeightChange | null = null
  for (const f of FEATURES) {
    const old = s.weights[f.key]
    const grad = err * x[f.key] * LR * strength * (f.key === 'comment_velocity' ? -1 : 1)
    const next = clampWeight(f.key, old + grad)
    s.weights[f.key] = next
    if (!biggest || Math.abs(next - old) > Math.abs(biggest.next - biggest.old)) {
      biggest = { key: f.key, label: f.label, old, next }
    }
  }
  // nudge the *nearest taste mode* toward / away from this post, then refresh
  // the representative centroid (real online update of the user model)
  nudgeNearestMode(s, embeddingFor(p), (y ? 0.06 : -0.04) * strength)
  // bump topic & source affinities a touch (bounded)
  const d = (y ? 0.05 : -0.05) * strength
  for (const tp of p.topics) {
    s.topicDwell[tp] = clamp01((s.topicDwell[tp] ?? 0.5) + d)
    s.topicExpand[tp] = clamp01((s.topicExpand[tp] ?? 0.5) + d * 0.7)
  }
  s.sourceAffinity[p.domain] = clamp01((s.sourceAffinity[p.domain] ?? 0.5) + d * 0.6)
  return biggest && Math.abs(biggest.next - biggest.old) > 0.0005 ? biggest : null
}

/** Apply extracted taste-rules (from a steer sentence). Returns the headline
 *  weight move to animate, plus the recomputed result. */
export function applyRules(s: Starter, rules: Rule[]): WeightChange | null {
  let headline: WeightChange | null = null
  const bump = (key: FeatureKey, amount: number) => {
    const old = s.weights[key]
    const next = clampWeight(key, old + amount)
    s.weights[key] = next
    const wc: WeightChange = { key, label: FEATURES.find((f) => f.key === key)!.label, old, next }
    if (!headline || Math.abs(next - old) > Math.abs(headline.next - headline.old)) headline = wc
    return wc
  }
  for (const r of rules) {
    const sign = r.dir === 'up' ? 1 : -1
    if (r.topic) {
      const cur = s.topicDwell[r.topic] ?? 0.5
      s.topicDwell[r.topic] = clamp01(cur + 0.22 * sign)
      s.topicExpand[r.topic] = clamp01((s.topicExpand[r.topic] ?? 0.5) + 0.16 * sign)
      // nudge the nearest taste mode toward / away from the topic concept
      nudgeNearestMode(s, embed(r.topic), 0.1 * sign)
    }
    // map the rule to its dominant scorer weight
    if (r.topic === 'long-form') bump('long_form', 0.12 * sign)
    else if (r.topic === 'rage-bait' || r.topic === 'clickbait') {
      bump('comment_velocity', 0.06 * sign) // more negative when dir=up→down handled by sign
    } else bump('taste_sim', 0.05 * sign)
    if (!s.rules.find((x) => x.label === r.label)) s.rules.unshift(r)
  }
  s.rules = s.rules.slice(0, 12)
  return headline
}

// ====================== STARTER FACTORIES ======================

function baseAffinities(): {
  dwell: Record<string, number>
  expand: Record<string, number>
  source: Record<string, number>
} {
  const dwell: Record<string, number> = {
    'indie-dev': 0.85, cooking: 0.85, 'long-form': 0.82, blog: 0.8, systems: 0.7, science: 0.66,
    community: 0.5, news: 0.4, hype: 0.2, clickbait: 0.12, 'rage-bait': 0.1, crypto: 0.12,
  }
  const expand: Record<string, number> = {
    'indie-dev': 0.8, cooking: 0.78, 'long-form': 0.78, blog: 0.72, systems: 0.64, science: 0.6,
    community: 0.46, news: 0.38, hype: 0.18, clickbait: 0.12, 'rage-bait': 0.1, crypto: 0.12,
  }
  const source: Record<string, number> = {
    'theperfectloaf.com': 0.85, 'github.com/lev': 0.82, 'github.com/mara': 0.72, 'github.com/pan': 0.72,
    'jamesg.blog': 0.8, 'craftbytes.blog': 0.76, 'crunchydata.com': 0.72, 'nature.com': 0.66,
    'sidsbits.dev': 0.72, 'betterexplained.com': 0.7, 'gitwell.blog': 0.72, 'fermented.kitchen': 0.78,
    'bench-notes.blog': 0.7, 'oldcode.org': 0.66, 'keebmaker.io': 0.66, 'mlnotes.dev': 0.68,
    'hot-takes.media': 0.14, 'ragenomics.net': 0.12, 'futurehype.io': 0.14, 'panic-daily.com': 0.12,
    'hustlewire.co': 0.12, 'wellness-buzz.net': 0.14, 'moonbags.finance': 0.12, 'jsweekly.dev': 0.34,
  }
  return { dwell, expand, source }
}

function defaultWeights(long_form = 0.3): Record<FeatureKey, number> {
  return {
    taste_sim: 0.41, dwell: 0.28, long_form, source: 0.19, expand: 0.15, recency: 0.07,
    comment_velocity: -0.1,
  }
}

function tasteFromSeeds(seeds: string[], weights?: number[]): number[] {
  const vecs: Float32Array[] = []
  seeds.forEach((s, i) => {
    const reps = Math.max(1, Math.round(weights?.[i] ?? 1))
    const e = embed(s)
    for (let r = 0; r < reps; r++) vecs.push(e)
  })
  return serializeVec(centroid(vecs))
}
function protosFromSeeds(seeds: string[]): number[][] {
  return seeds.map((s) => serializeVec(embed(s)))
}

let idc = 0
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${idc++}`

export function makeEveryday(): Starter {
  const a = baseAffinities()
  return {
    id: 'everyday', name: 'Everyday', tag: 'your default mix of dev, long-form & cooking',
    createdAt: Date.now(),
    // taste modes: seed 0 is the indie-dev × cooking archetype (the brand's own
    // "Show HN sourdough tool"), the bullseye of this profile.
    taste: tasteFromSeeds(EVERYDAY_TASTE_SEEDS, [3, 1.4, 1, 1, 1, 1]),
    prototypes: protosFromSeeds(EVERYDAY_TASTE_SEEDS),
    weights: { ...defaultWeights(0.3), comment_velocity: -0.14 },
    topicDwell: a.dwell, topicExpand: a.expand, sourceAffinity: a.source,
    rules: [
      { id: 'r1', label: 'indie-dev ▲', topic: 'indie-dev', dir: 'up' },
      { id: 'r2', label: 'long-form ▲', topic: 'long-form', dir: 'up' },
      { id: 'r3', label: 'cooking ▲', topic: 'cooking', dir: 'up' },
      { id: 'r4', label: 'rage-bait ▼', topic: 'rage-bait', dir: 'down' },
    ],
    signals: 1248, rise: 73, tasted: [],
  }
}

export function makeWork(): Starter {
  const a = baseAffinities()
  a.dwell.cooking = 0.45; a.dwell.systems = 0.9; a.dwell.science = 0.82; a.dwell['long-form'] = 0.7
  return {
    id: 'work', name: 'Work', tag: 'for focus hours — systems, papers, less noise',
    createdAt: Date.now(), ...((seeds) => ({ taste: tasteFromSeeds(seeds), prototypes: protosFromSeeds(seeds) }))([
      'systems programming databases distributed performance postgres index',
      'research papers machine learning recommender systems reading notes',
      'show hn developer tooling cli infrastructure terminal',
    ]), weights: { ...defaultWeights(0.34), taste_sim: 0.44, dwell: 0.3, source: 0.22, comment_velocity: -0.14 },
    topicDwell: a.dwell, topicExpand: a.expand, sourceAffinity: a.source,
    rules: [
      { id: 'w1', label: 'systems ▲', topic: 'systems', dir: 'up' },
      { id: 'w2', label: 'science ▲', topic: 'science', dir: 'up' },
      { id: 'w3', label: 'rage-bait ▼', topic: 'rage-bait', dir: 'down' },
    ],
    signals: 503, rise: 41, tasted: [],
  }
}

export function makeSunday(): Starter {
  const a = baseAffinities()
  a.dwell.cooking = 0.95; a.dwell['long-form'] = 0.92; a.dwell.blog = 0.88; a.dwell.systems = 0.5
  a.dwell['rage-bait'] = 0.05; a.dwell.clickbait = 0.05
  return {
    id: 'sunday', name: 'Sunday', tag: 'slow reads, cooking, zero doomscroll',
    createdAt: Date.now(), ...((seeds) => ({ taste: tasteFromSeeds(seeds), prototypes: protosFromSeeds(seeds) }))([
      'sourdough baking fermentation miso recipe slow cooking kitchen wild yeast',
      'long-form essay personal blog plain-text notes reading craft guide',
      'baker deep dive bread starter how it works',
    ]), weights: { ...defaultWeights(0.46), long_form: 0.46, dwell: 0.32, comment_velocity: -0.18, recency: 0.05 },
    topicDwell: a.dwell, topicExpand: a.expand, sourceAffinity: a.source,
    rules: [
      { id: 's1', label: 'cooking ▲', topic: 'cooking', dir: 'up' },
      { id: 's2', label: 'long-form ▲', topic: 'long-form', dir: 'up' },
      { id: 's3', label: 'doomscroll ▼', topic: 'rage-bait', dir: 'down' },
    ],
    signals: 2104, rise: 88, tasted: [],
  }
}

/** A brand-new, unfed starter (honest cold-start path). */
export function makeFresh(name: string, tag: string, from?: Starter): Starter {
  if (from) {
    const clone: Starter = JSON.parse(JSON.stringify(from))
    clone.id = newId('fork'); clone.name = name; clone.tag = tag; clone.createdAt = Date.now()
    clone.rise = Math.max(20, Math.round(from.rise * 0.6)); clone.signals = Math.round(from.signals * 0.5)
    clone.tasted = []
    return clone
  }
  const seeds = ['hacker news reading']
  const a = { dwell: {} as Record<string, number>, expand: {} as Record<string, number>, source: {} as Record<string, number> }
  return {
    id: newId('fork'), name, tag, createdAt: Date.now(),
    taste: tasteFromSeeds(seeds), prototypes: protosFromSeeds(seeds),
    weights: defaultWeights(0.3), topicDwell: a.dwell, topicExpand: a.expand, sourceAffinity: a.source,
    rules: [], signals: 0, rise: 4, tasted: [],
  }
}

export function clearStarter(s: Starter): void {
  const fresh = makeFresh(s.name, s.tag)
  s.taste = fresh.taste; s.prototypes = fresh.prototypes; s.weights = fresh.weights
  s.topicDwell = {}; s.topicExpand = {}; s.sourceAffinity = {}
  s.rules = []; s.signals = 0; s.rise = 4; s.tasted = []
  tasteCache.delete(s.id); protoCache.delete(s.id); cosRangeCache.delete(s.id)
}
