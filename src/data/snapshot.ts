/* ============================================================
   SOURDOUGH · Hacker News front-page snapshot (bundled, offline)
   ------------------------------------------------------------
   A captured HN front page. Bundling it (rather than fetching live) is what
   makes `network: 0` literally true at runtime and the demo reproducible.
   `originalRank` is the order the *site* serves (engagement-loud up top);
   the ranker computes YOUR order from it.

   Topics are curated tags used for the interpretable "why" and the learned
   per-topic affinities. The first 7 posts are verbatim from the S3 mockup.
   ============================================================ */

export interface Post {
  id: number
  originalRank: number // the platform's order (1 = top of HN as served)
  title: string
  domain: string
  author: string
  points: number
  comments: number
  ageHours: number
  topics: string[]
  lengthScore: number // 0..1 — how "long-form" the read is
}

export const TOPIC_LABELS: Record<string, string> = {
  'indie-dev': 'indie-dev',
  systems: 'systems',
  cooking: 'cooking',
  'long-form': 'long-form',
  blog: 'personal blogs',
  science: 'science',
  community: 'community',
  'rage-bait': 'rage-bait',
  clickbait: 'clickbait',
  crypto: 'crypto-hype',
  news: 'news',
  hype: 'hype',
}

export const SNAPSHOT: Post[] = [
  // ——— loud engagement-bait the platform floats to the top ———
  { id: 1, originalRank: 1, title: 'Your morning routine is secretly destroying your brain, expert warns', domain: 'hot-takes.media', author: 'viralbot', points: 512, comments: 940, ageHours: 1, topics: ['rage-bait', 'clickbait'], lengthScore: 0.18 },
  { id: 2, originalRank: 2, title: 'Why everyone who disagrees with you is wrong about the economy', domain: 'ragenomics.net', author: 'takemachine', points: 488, comments: 1203, ageHours: 2, topics: ['rage-bait'], lengthScore: 0.2 },
  { id: 3, originalRank: 3, title: 'AI will replace every programmer by next year, expert claims', domain: 'futurehype.io', author: 'doomscroll', points: 470, comments: 880, ageHours: 2, topics: ['rage-bait', 'hype'], lengthScore: 0.22 },
  { id: 4, originalRank: 4, title: 'Markets in turmoil: the crash everyone fears is finally coming', domain: 'panic-daily.com', author: 'beartrap', points: 430, comments: 760, ageHours: 3, topics: ['rage-bait'], lengthScore: 0.2 },
  { id: 5, originalRank: 5, title: 'This one productivity hack will 10x your life (CEOs hate it)', domain: 'hustlewire.co', author: 'grindset', points: 410, comments: 520, ageHours: 2, topics: ['clickbait'], lengthScore: 0.16 },

  // ——— your taste, scattered and buried in the platform order ———
  { id: 6, originalRank: 6, title: 'The quiet joy of keeping a personal wiki for ten years', domain: 'jamesg.blog', author: 'jamesg', points: 301, comments: 142, ageHours: 5, topics: ['long-form', 'blog'], lengthScore: 0.9 },
  { id: 7, originalRank: 7, title: 'Show HN: A tiny sourdough hydration calculator, written in pure Rust', domain: 'github.com/lev', author: 'levkivskyi', points: 214, comments: 88, ageHours: 3, topics: ['indie-dev', 'cooking'], lengthScore: 0.55 },

  { id: 8, originalRank: 8, title: "The shocking truth about why you're always tired", domain: 'wellness-buzz.net', author: 'clickfarm', points: 360, comments: 610, ageHours: 4, topics: ['clickbait'], lengthScore: 0.15 },
  { id: 9, originalRank: 9, title: 'Hot take: remote work is quietly destroying civilization', domain: 'hot-takes.media', author: 'ragequit', points: 340, comments: 700, ageHours: 3, topics: ['rage-bait'], lengthScore: 0.24 },

  { id: 10, originalRank: 10, title: "How sourdough fermentation actually works (a baker's deep dive)", domain: 'theperfectloaf.com', author: 'maurizio', points: 176, comments: 54, ageHours: 2, topics: ['cooking', 'long-form'], lengthScore: 0.92 },

  { id: 11, originalRank: 11, title: 'Crypto is the only way to escape the system, founder insists', domain: 'moonbags.finance', author: 'tothemoon', points: 300, comments: 540, ageHours: 4, topics: ['crypto', 'hype'], lengthScore: 0.2 },

  { id: 12, originalRank: 12, title: 'Postgres full-text search is underrated', domain: 'crunchydata.com', author: 'craigkerstiens', points: 142, comments: 67, ageHours: 4, topics: ['systems'], lengthScore: 0.6 },
  { id: 13, originalRank: 13, title: 'Influencer reveals the one morning habit that changed everything', domain: 'hustlewire.co', author: 'risenshine', points: 280, comments: 410, ageHours: 5, topics: ['clickbait'], lengthScore: 0.17 },
  { id: 14, originalRank: 14, title: 'A field guide to reading dense academic papers without burning out', domain: 'nature.com', author: 'sciread', points: 98, comments: 31, ageHours: 6, topics: ['long-form', 'science'], lengthScore: 0.88 },
  { id: 15, originalRank: 15, title: 'New JavaScript framework promises to finally replace React', domain: 'jsweekly.dev', author: 'frameworkchurn', points: 190, comments: 320, ageHours: 5, topics: ['hype'], lengthScore: 0.35 },
  { id: 16, originalRank: 16, title: 'Show HN: I wrote a tiny terminal file manager in Zig', domain: 'github.com/mara', author: 'mara', points: 130, comments: 60, ageHours: 4, topics: ['indie-dev', 'systems'], lengthScore: 0.45 },
  { id: 17, originalRank: 17, title: 'The unreasonable effectiveness of plain-text notes', domain: 'craftbytes.blog', author: 'plaintextpete', points: 160, comments: 90, ageHours: 7, topics: ['long-form', 'blog'], lengthScore: 0.85 },
  { id: 18, originalRank: 18, title: 'Apple announces new MacBook Pro lineup', domain: 'theverge.com', author: 'gadgetdesk', points: 220, comments: 300, ageHours: 6, topics: ['news'], lengthScore: 0.3 },
  { id: 19, originalRank: 19, title: 'A from-scratch guide to making miso at home', domain: 'fermented.kitchen', author: 'kojilover', points: 90, comments: 40, ageHours: 8, topics: ['cooking', 'long-form'], lengthScore: 0.9 },
  { id: 20, originalRank: 20, title: 'How I cut my Postgres bill 80% with one index', domain: 'sidsbits.dev', author: 'sidx', points: 150, comments: 95, ageHours: 5, topics: ['systems', 'indie-dev'], lengthScore: 0.7 },
  { id: 21, originalRank: 21, title: "Ask HN: What's your favorite underrated CLI tool?", domain: 'news.ycombinator.com', author: 'curiousdev', points: 170, comments: 240, ageHours: 6, topics: ['community', 'indie-dev'], lengthScore: 0.4 },
  { id: 22, originalRank: 22, title: 'Building a mechanical keyboard firmware from scratch', domain: 'keebmaker.io', author: 'switchplate', points: 120, comments: 70, ageHours: 7, topics: ['indie-dev', 'systems'], lengthScore: 0.78 },
  { id: 23, originalRank: 23, title: 'Launch HN: We built a faster CI runner (YC S25)', domain: 'fastci.dev', author: 'cifounder', points: 110, comments: 130, ageHours: 5, topics: ['community', 'systems'], lengthScore: 0.42 },
  { id: 24, originalRank: 24, title: 'Why I still keep a paper lab notebook', domain: 'bench-notes.blog', author: 'drchlo', points: 85, comments: 45, ageHours: 9, topics: ['science', 'blog', 'long-form'], lengthScore: 0.82 },
  { id: 25, originalRank: 25, title: 'The history of the semicolon in programming languages', domain: 'oldcode.org', author: 'syntaxhist', points: 140, comments: 110, ageHours: 8, topics: ['long-form', 'systems'], lengthScore: 0.86 },
  { id: 26, originalRank: 26, title: 'A visual introduction to the Fourier transform', domain: 'betterexplained.com', author: 'kalidviz', points: 175, comments: 120, ageHours: 7, topics: ['science', 'long-form'], lengthScore: 0.84 },
  { id: 27, originalRank: 27, title: 'The quiet craft of writing good commit messages', domain: 'gitwell.blog', author: 'commitpoet', points: 115, comments: 80, ageHours: 8, topics: ['indie-dev', 'long-form'], lengthScore: 0.8 },
  { id: 28, originalRank: 28, title: "A baker's guide to wild yeast starters", domain: 'theperfectloaf.com', author: 'maurizio', points: 95, comments: 50, ageHours: 10, topics: ['cooking', 'long-form'], lengthScore: 0.88 },
  { id: 29, originalRank: 29, title: 'Show HN: Offline-first recipe manager, no account, no cloud', domain: 'github.com/pan', author: 'panko', points: 105, comments: 65, ageHours: 6, topics: ['indie-dev', 'cooking'], lengthScore: 0.5 },
  { id: 30, originalRank: 30, title: 'Notes on reading 100 papers on recommender systems', domain: 'mlnotes.dev', author: 'embedhead', points: 130, comments: 75, ageHours: 7, topics: ['science', 'long-form', 'systems'], lengthScore: 0.86 },
]

/** Seed phrases that define the pre-warmed "Everyday" taste vector — what
 *  weeks of feeding this starter would have centred it on. */
export const EVERYDAY_TASTE_SEEDS = [
  'show hn sourdough hydration calculator written in rust tiny project tool',
  'sourdough bread baking fermentation wild yeast starter recipe hydration',
  'show hn indie developer side project open source rust zig terminal tool',
  'long-form essay personal blog plain-text notes wiki writing craft',
  'systems programming postgres databases performance index',
  'science papers reading research lab notebook',
]
