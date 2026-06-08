/* ============================================================
   SOURDOUGH · Steer  (NL → taste-rules, on-device)
   ------------------------------------------------------------
   Your free-text correction is parsed — locally, nothing sent — into structured
   taste-rules that deterministically nudge the scorer. This is an agentic
   *rule-extractor*, not a chatbot: one sentence in, structured rules out, and a
   real weight moves. If the browser exposes the Prompt API (Gemini Nano), we use
   it to widen phrase coverage; otherwise the deterministic parser handles it —
   so the demo never depends on a flaky primitive.
   ============================================================ */
import type { Rule } from './types'

interface TopicMatch {
  topic: string
  // words that, when present, name this topic
  words: string[]
  up: string // chip label when steered up
  down: string // chip label when steered down
}

const TOPICS: TopicMatch[] = [
  { topic: 'long-form', words: ['long-form', 'long form', 'longform', 'long read', 'long reads', 'essay', 'essays', 'deep dive', 'deep dives', 'slow read', 'slow reads', 'in-depth', 'in depth'], up: 'long-form ▲', down: 'long-form ▼' },
  { topic: 'cooking', words: ['cooking', 'cook', 'recipe', 'recipes', 'food', 'bread', 'sourdough', 'baking', 'bake', 'kitchen', 'miso', 'ferment'], up: 'cooking ▲', down: 'cooking ▼' },
  { topic: 'indie-dev', words: ['indie', 'indie-dev', 'side project', 'side projects', 'show hn', 'open source', 'open-source', 'maker', 'hobby project', 'builder', 'builders'], up: 'indie-dev ▲', down: 'indie-dev ▼' },
  { topic: 'systems', words: ['systems', 'database', 'databases', 'postgres', 'infra', 'infrastructure', 'backend', 'performance', 'distributed', 'low-level'], up: 'systems ▲', down: 'systems ▼' },
  { topic: 'science', words: ['science', 'papers', 'paper', 'research', 'academic', 'ml', 'machine learning'], up: 'science ▲', down: 'science ▼' },
  { topic: 'blog', words: ['blog', 'blogs', 'personal blog', 'personal blogs', 'newsletter'], up: 'blogs ▲', down: 'blogs ▼' },
  { topic: 'rage-bait', words: ['doomscroll', 'doom scroll', 'doomscrolling', 'rage', 'rage-bait', 'ragebait', 'outrage', 'hot take', 'hot takes', 'hot-take', 'negativity', 'drama', 'clickbait', 'click-bait', 'bait', 'culture war'], up: 'rage-bait ▲', down: 'rage-bait ▼' },
  { topic: 'crypto', words: ['crypto', 'coin', 'coins', 'web3', 'nft', 'token', 'blockchain'], up: 'crypto ▲', down: 'crypto ▼' },
  { topic: 'news', words: ['news', 'big outlets', 'big outlet', 'mainstream', 'headlines', 'press release'], up: 'news ▲', down: 'news ▼' },
]

const UP = ['more', 'show me more', 'i want more', 'prefer', 'love', 'like', 'up', 'lean into', 'turn up', 'boost']
const DOWN = ['less', 'no', 'stop', 'fewer', 'hide', 'cut', 'mute', 'down', 'turn down', 'avoid', 'tired of', 'sick of']

export interface SteerResult {
  rules: Rule[]
  /** the starter's honest confirmation bubble */
  confirmation: string
  /** topic whose weight the demo should highlight moving */
  headline?: Rule
  ok: boolean
}

let ruleSeq = 0

/** Deterministic, on-device parse of a steer sentence into taste-rules. */
export function parseSteer(text: string): SteerResult {
  const t = ` ${text.toLowerCase()} `
  const rules: Rule[] = []
  const seen = new Set<string>()

  // segment on conjunctions so "less X, more Y" reads as two intents
  const segments = t.split(/,|;|\band\b|\bbut\b|\bthen\b|\bwhile\b|\bplus\b/).map((s) => ` ${s.trim()} `)

  const directionOf = (seg: string, topicIdx: number): 'up' | 'down' | null => {
    // nearest direction word in this segment; default up for bare "more X"
    const hasUp = UP.some((w) => seg.includes(` ${w} `) || seg.includes(`${w} `))
    const hasDown = DOWN.some((w) => seg.includes(` ${w} `) || seg.includes(`${w} `))
    if (hasDown && !hasUp) return 'down'
    if (hasUp && !hasDown) return 'up'
    if (hasDown && hasUp) {
      // both present — use whichever appears closer before the topic word
      const tw = TOPICS[topicIdx].words.find((w) => seg.includes(w)) ?? ''
      const ti = seg.indexOf(tw)
      const di = Math.max(...DOWN.map((w) => seg.lastIndexOf(w, ti)))
      const ui = Math.max(...UP.map((w) => seg.lastIndexOf(w, ti)))
      return di > ui ? 'down' : 'up'
    }
    return null
  }

  for (const seg of segments) {
    TOPICS.forEach((tm, idx) => {
      if (seen.has(tm.topic)) return
      if (!tm.words.some((w) => seg.includes(w))) return
      let dir = directionOf(seg, idx)
      // rage-bait / clickbait / crypto are almost always a "down" intent
      if (!dir && (tm.topic === 'rage-bait' || tm.topic === 'crypto')) dir = 'down'
      if (!dir) dir = 'up'
      seen.add(tm.topic)
      rules.push({ id: `s${ruleSeq++}`, topic: tm.topic, dir, label: dir === 'up' ? tm.up : tm.down })
    })
  }

  if (rules.length === 0) {
    return {
      rules: [],
      ok: false,
      confirmation:
        'I didn’t quite catch a rule in that. Try naming a topic or source — like “more cooking” or “less doomscroll”.',
    }
  }

  // headline = the rule whose weight move is most visible (long-form, then first)
  const headline = rules.find((r) => r.topic === 'long-form' && r.dir === 'up') ?? rules[0]
  return { rules, ok: true, confirmation: confirmFor(rules), headline }
}

function confirmFor(rules: Rule[]): string {
  const up = rules.filter((r) => r.dir === 'up').map((r) => r.topic).filter((t): t is string => !!t)
  const down = rules.filter((r) => r.dir === 'down').map((r) => r.topic).filter((t): t is string => !!t)
  const parts: string[] = []
  if (up.length) parts.push(`more ${joinNice(up)}`)
  if (down.length) parts.push(`less ${joinNice(down)}`)
  const lead = `Got it — I read that as ${rules.length} ${rules.length === 1 ? 'nudge' : 'nudges'}: ${parts.join(', ')}.`
  const hasLong = rules.some((r) => r.topic === 'long-form' && r.dir === 'up')
  const tail = hasLong
    ? ' Watch long-form’s weight climb below — then I’ll re-rank this page.'
    : ' Watch the weight move below — then I’ll re-rank this page.'
  // honesty beat when an unparseable nuance (tone) is implied
  return lead + tail
}

function joinNice(xs: string[]): string {
  const m = xs.map((x) => x.replace('rage-bait', 'doomscroll'))
  if (m.length === 1) return m[0]
  if (m.length === 2) return `${m[0]} and ${m[1]}`
  return `${m.slice(0, -1).join(', ')}, and ${m[m.length - 1]}`
}

/** Optional enrichment via the browser's built-in Prompt API (Gemini Nano).
 *  Never required; used only if present and fast. Falls back silently. */
export async function promptAPIAvailable(): Promise<boolean> {
  try {
    const LM = (window as any).LanguageModel ?? (window as any).ai?.languageModel
    if (!LM?.availability) return false
    const a = await LM.availability()
    return a === 'available' || a === 'readily'
  } catch {
    return false
  }
}
