/* ============================================================
   SOURDOUGH · live-feed topic inference
   ------------------------------------------------------------
   Real Hacker News posts don't ship with the curated `topics` the bundled
   snapshot has, so we infer them on-device from the title + domain into the
   same vocabulary the ranker already learns per-topic affinities for. Cheap,
   deterministic, and good enough to drive the interpretable "why".
   ============================================================ */

export type Topic =
  | 'indie-dev' | 'systems' | 'cooking' | 'long-form' | 'blog' | 'science'
  | 'community' | 'rage-bait' | 'clickbait' | 'crypto' | 'news' | 'hype'

const KW: Array<[Topic, RegExp]> = [
  ['cooking', /\b(sourdough|bread|baking|bake|recipe|cooking|cook|kitchen|ferment|miso|coffee|espresso|tea|food|cheese|brew(ing)?|pizza|pasta)\b/],
  ['systems', /\b(postgres|sqlite|database|kernel|linux|compiler|rust|zig|golang|\bgo\b|kubernetes|docker|distributed|latency|throughput|memory|cpu|gpu|assembly|filesystem|networking|protocol|performance|concurren|parser|byte|low-level|systems)\b/],
  ['indie-dev', /\b(show hn|launch hn|i built|i made|i wrote|side project|my (app|tool|project|game)|open[- ]source|self-hosted|cli|terminal|hobby|weekend project|built a|making a)\b/],
  ['science', /\b(paper|papers|study|research|arxiv|quantum|physics|biology|neuro|genome|astronomy|mathematics|theorem|proof|algorithm|machine learning|\bml\b|\bai\b model|dataset)\b/],
  ['long-form', /\b(essay|deep dive|a history of|the story of|notes on|in depth|in-depth|long[- ]read|retrospective|lessons|years? of|how .* works|guide to|understanding)\b/],
  ['crypto', /\b(crypto|bitcoin|ethereum|web3|nft|blockchain|token|defi|coin|wallet)\b/],
  ['rage-bait', /\b(destroy(ing|s)?|shocking|outrage|everyone is wrong|you('| a)?re wrong|hate(s|d)? this|worst|disaster|crisis|doomed|the truth about|nobody (is )?talking|war on|killing|dead\b|rage)\b/],
  ['clickbait', /\b(you won'?t believe|this one|will change your|hack(s)?\b|\b10x\b|secret(s)?|simple trick|here'?s why|the real reason|productivity)\b/],
  ['hype', /\b(revolutionary|game[- ]chang|will replace|the future of|next big|finally|breakthrough|insane|mind[- ]blow|unbelievable|disrupt)\b/],
  ['news', /\b(announce(s|d)?|launches|raises|acquir(es|ed)|lay ?offs|report|q[1-4] \d|earnings|billion|million in|ipo|funding round)\b/],
]

const DOMAIN: Array<[Topic, RegExp]> = [
  ['science', /(arxiv\.org|nature\.com|science\.org|\.edu|acm\.org|ieee\.org|biorxiv|plos|springer|quantamagazine)/],
  ['blog', /(\.blog$|bearblog|substack\.com|medium\.com|\.dev$|wordpress|ghost\.io|hashnode|\.me$|writeup)/],
  ['indie-dev', /(github\.com|gitlab\.com|sourcehut|codeberg|gitea|news\.ycombinator\.com\/item)/],
  ['cooking', /(seriouseats|theperfectloaf|kingarthurbaking|foodandwine|bonappetit|cooking|recipe|kitchen)/],
  ['news', /(nytimes|bbc\.|theverge|techcrunch|reuters|cnn\.|bloomberg|wsj\.|wired\.com|arstechnica|theguardian|cnbc|forbes)/],
  ['crypto', /(coindesk|cointelegraph|\.finance$|opensea|binance)/],
]

/** Infer up to ~3 topics for a live post. */
export function inferTopics(title: string, domain: string): Topic[] {
  const t = (title || '').toLowerCase()
  const d = (domain || '').toLowerCase()
  const hits = new Set<Topic>()
  for (const [topic, re] of KW) if (re.test(t)) hits.add(topic)
  for (const [topic, re] of DOMAIN) if (re.test(d)) hits.add(topic)
  // "Show/Ask/Launch HN" are community signals on top of the dev signal
  if (/^(show|ask|launch) hn/i.test(title)) { hits.add('community'); if (!/^ask/i.test(title)) hits.add('indie-dev') }
  // de-noise: if it looks like genuine maker/long-form, drop the soft negative tags
  if (hits.has('indie-dev') || hits.has('science') || hits.has('long-form') || hits.has('cooking')) {
    hits.delete('hype'); hits.delete('clickbait')
  }
  const out = [...hits].slice(0, 3)
  return out.length ? out : ['news'] // neutral-ish default
}

const LONG: Partial<Record<Topic, number>> = {
  'long-form': 0.9, blog: 0.82, science: 0.86, cooking: 0.84, systems: 0.62,
  'indie-dev': 0.5, community: 0.4, news: 0.28, hype: 0.22, clickbait: 0.16, 'rage-bait': 0.18, crypto: 0.22,
}
/** Heuristic "how long-form is this read" in [0,1]. */
export function inferLengthScore(topics: Topic[]): number {
  if (!topics.length) return 0.5
  return Math.max(...topics.map((t) => LONG[t] ?? 0.5))
}
