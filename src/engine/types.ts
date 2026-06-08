import type { Post } from '../data/snapshot'
export type { Post }

/** The six tunable scorer weights (the glass box) + comment-velocity, a
 *  noticed signal that learns a small negative weight. */
export interface Feature {
  key: FeatureKey
  /** technical label (settings sliders, glass box) */
  label: string
  /** plain-language label for the per-card "why" breakdown */
  plain: (p: Post) => string
  /** mono token used in the S5 glass-box expression */
  expr: string
}

export type FeatureKey =
  | 'taste_sim'
  | 'dwell'
  | 'long_form'
  | 'source'
  | 'expand'
  | 'recency'
  | 'comment_velocity'

/** A taste rule extracted from a steer sentence (F3). */
export interface Rule {
  id: string
  label: string // e.g. "long-form ▲"
  topic?: string
  dir: 'up' | 'down'
}

/** One starter = one living taste culture (a fork). */
export interface Starter {
  id: string
  name: string
  tag: string
  createdAt: number
  /** the representative taste vector (centroid of prototypes), serialized */
  taste: number[]
  /** taste "modes" — a small set of interest prototypes; taste-similarity is
   *  the best match across them (a multi-prototype user model). */
  prototypes: number[][]
  weights: Record<FeatureKey, number>
  topicDwell: Record<string, number>
  topicExpand: Record<string, number>
  sourceAffinity: Record<string, number>
  rules: Rule[]
  signals: number
  rise: number // 0..100 fermentation
  /** ids of posts already "tasted" this session (for signal counting) */
  tasted: number[]
}

/** A scored post, ready to render. */
export interface Scored {
  post: Post
  rawScore: number
  displayScore: number // 0..1, reconciles to baseline + Σ contributions
  baseline: number
  newRank: number
  /** signed position delta vs the platform — the "Rose +N / Sank −N" number */
  delta: number
  direction: 'rose' | 'sank' | 'flat'
  /** the always-visible one-line verdict */
  verdict: string
  contributions: Contribution[]
  counterfactual: string
  confidence: 'high' | 'medium' | 'low'
}

export interface Contribution {
  key: FeatureKey | 'other'
  label: string
  plain: string
  value: number // signed, in display space; bars + identity reconcile to score
}

export const FEATURES: Feature[] = [
  { key: 'taste_sim', label: 'taste-similarity', expr: 'taste_sim', plain: () => 'Like your taste' },
  { key: 'dwell', label: 'dwell time', expr: 'dwell', plain: () => 'You lingered on similar' },
  { key: 'long_form', label: 'long-form length', expr: 'long_form', plain: () => 'Long-form, your kind' },
  { key: 'source', label: 'source-affinity', expr: 'source', plain: (p) => `From ${p.domain}, which you read` },
  { key: 'expand', label: 'expand-rate', expr: 'expand', plain: () => 'You expand these' },
  { key: 'recency', label: 'recency', expr: 'recency', plain: () => 'Fresh right now' },
  { key: 'comment_velocity', label: 'comment-velocity', expr: 'comments', plain: () => 'Busy comment thread' },
]

/** The six weights shown in the glass box & settings sliders (comment-velocity
 *  is a learned background signal, surfaced in the per-card breakdown only). */
export const GLASS_KEYS: FeatureKey[] = ['taste_sim', 'dwell', 'long_form', 'source', 'expand', 'recency']
