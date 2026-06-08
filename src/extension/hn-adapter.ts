/* ============================================================
   SOURDOUGH · Hacker News DOM adapter
   ------------------------------------------------------------
   Reads the REAL news.ycombinator.com front page into the engine's `Post`
   shape, and keeps a handle on each post's table rows so the content script can
   physically reorder them. Pure read of the page you're already on — no network.
   ============================================================ */
import type { Post } from '../engine/types'
import { inferTopics, inferLengthScore } from './topics'

export interface LivePost extends Post {
  url: string
}
export interface ParsedFeed {
  posts: LivePost[]
  /** post id → the table rows that belong to it (athing + subtext + spacer) */
  groups: Map<number, HTMLElement[]>
  /** the <tbody> the rows live in (reorder target) */
  container: HTMLElement | null
}

function num(text: string | null | undefined): number {
  const m = (text || '').replace(/[, ]/g, ' ').match(/\d[\d.]*/)
  return m ? parseInt(m[0], 10) : 0
}

function ageHoursFrom(subtext: Element | null): number {
  const age = subtext?.querySelector('.age')
  const title = age?.getAttribute('title') || ''
  // HN age title looks like "2026-06-06T19:17:46 1780773466" — the 2nd token is unix seconds
  const unix = parseInt(title.split(/\s+/).pop() || '', 10)
  if (unix > 1e9) return Math.max(0.1, (Date.now() / 1000 - unix) / 3600)
  // fallback: parse "4 hours ago" / "2 days ago" / "35 minutes ago"
  const t = (age?.textContent || '').toLowerCase()
  const n = num(t)
  if (/minute/.test(t)) return Math.max(0.1, n / 60)
  if (/hour/.test(t)) return Math.max(0.1, n)
  if (/day/.test(t)) return n * 24
  return 3
}

function commentsFrom(subtext: Element | null): number {
  const links = subtext ? Array.from(subtext.querySelectorAll('a')) : []
  const c = links.find((a) => /comment/i.test(a.textContent || ''))
  return c ? num(c.textContent) : 0
}

function domainFrom(athing: Element, url: string): string {
  const sitestr = athing.querySelector('.sitestr')?.textContent?.trim()
  if (sitestr) return sitestr
  try { return new URL(url, location.href).hostname.replace(/^www\./, '') } catch { return 'news.ycombinator.com' }
}

/** Parse the current HN page. Safe to call on any HN list page. */
export function parseFeed(doc: Document = document): ParsedFeed {
  const athings = Array.from(doc.querySelectorAll<HTMLElement>('tr.athing'))
  const posts: LivePost[] = []
  const groups = new Map<number, HTMLElement[]>()
  let container: HTMLElement | null = null

  athings.forEach((athing, i) => {
    const id = parseInt(athing.id, 10) || 100000 + i
    const link =
      athing.querySelector<HTMLAnchorElement>('.titleline a') ||
      athing.querySelector<HTMLAnchorElement>('.storylink, a.titlelink') ||
      athing.querySelector<HTMLAnchorElement>('td.title > a, .title a:not(.rank)')
    const title = (link?.textContent || '').trim()
    if (!title) return
    const url = link?.getAttribute('href') || ''
    const domain = domainFrom(athing, url)

    const subtext = athing.nextElementSibling // the subtext <tr>
    const points = num(subtext?.querySelector('.score')?.textContent)
    const author = subtext?.querySelector('.hnuser')?.textContent?.trim() || 'unknown'
    const ageHours = ageHoursFrom(subtext)
    const comments = commentsFrom(subtext)

    const topics = inferTopics(title, domain)
    const lengthScore = inferLengthScore(topics)

    posts.push({ id, originalRank: i + 1, title, domain, author, points, comments, ageHours, topics, lengthScore, url })

    const rows: HTMLElement[] = [athing]
    if (subtext && subtext.tagName === 'TR') rows.push(subtext as HTMLElement)
    const spacer = subtext?.nextElementSibling
    if (spacer && spacer.classList.contains('spacer')) rows.push(spacer as HTMLElement)
    groups.set(id, rows)
    if (!container) container = athing.parentElement as HTMLElement
  })

  return { posts, groups, container }
}
