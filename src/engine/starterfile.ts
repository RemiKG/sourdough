/* ============================================================
   SOURDOUGH · The .dough file  (own it & carry it)
   ------------------------------------------------------------
   Your starter is a file you hold: taste vector + prototypes + rules + scorer
   weights, versioned and content-hashed (SHA-256 over the canonical payload,
   computed on-device via Web Crypto — no server). Edit a byte and the hash won't
   match: an on-device integrity check that catches corruption. Re-import on a
   fresh profile and the feed knows you on the first scroll — cold-start solved by
   ownership.
   ============================================================ */
import type { Starter } from './types'

export const DOUGH_VERSION = 3
const MAGIC = 'sourdough-starter'

export interface DoughPayload {
  name: string
  tag: string
  createdAt: number
  exportedAt: number
  taste: number[]
  prototypes: number[][]
  weights: Record<string, number>
  topicDwell: Record<string, number>
  topicExpand: Record<string, number>
  sourceAffinity: Record<string, number>
  rules: Starter['rules']
  signals: number
  rise: number
}
export interface DoughFile {
  format: typeof MAGIC
  version: number
  payload: DoughPayload
  sig: string
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

function payloadOf(s: Starter, exportedAt: number): DoughPayload {
  return {
    name: s.name, tag: s.tag, createdAt: s.createdAt, exportedAt,
    taste: s.taste, prototypes: s.prototypes, weights: s.weights,
    topicDwell: s.topicDwell, topicExpand: s.topicExpand, sourceAffinity: s.sourceAffinity,
    rules: s.rules, signals: s.signals, rise: s.rise,
  }
}

export async function buildDough(s: Starter, exportedAt: number): Promise<DoughFile> {
  const payload = payloadOf(s, exportedAt)
  const sig = await sha256Hex(JSON.stringify(payload))
  return { format: MAGIC, version: DOUGH_VERSION, payload, sig }
}

export function doughString(file: DoughFile): string {
  return JSON.stringify(file, null, 2)
}

/** Approximate on-disk size, used for the "v3 · NN KB" label. */
export function doughSizeKB(file: DoughFile): string {
  const bytes = new Blob([doughString(file)]).size
  return (bytes / 1024).toFixed(1) + ' KB'
}

export interface ImportResult {
  ok: boolean
  error?: string
  starter?: Starter
  version?: number
  olderVersion?: boolean
}

export async function parseDough(text: string, idFactory: () => string): Promise<ImportResult> {
  let file: DoughFile
  try {
    file = JSON.parse(text)
  } catch {
    return { ok: false, error: 'That doesn’t look like a starter file. Sourdough exports end in .dough — try the one you downloaded.' }
  }
  if (!file || file.format !== MAGIC || !file.payload) {
    return { ok: false, error: 'That doesn’t look like a starter file. Sourdough exports end in .dough — try the one you downloaded.' }
  }
  const expected = await sha256Hex(JSON.stringify(file.payload))
  if (file.sig && file.sig !== expected) {
    return { ok: false, error: 'This starter’s signature doesn’t match — the file looks edited or corrupt. Current starter untouched.' }
  }
  const p = file.payload
  const starter: Starter = {
    id: idFactory(),
    name: p.name || 'Imported', tag: p.tag || 'imported starter', createdAt: p.createdAt || Date.now(),
    taste: p.taste || [], prototypes: p.prototypes || (p.taste ? [p.taste] : []),
    weights: p.weights as Starter['weights'],
    topicDwell: p.topicDwell || {}, topicExpand: p.topicExpand || {}, sourceAffinity: p.sourceAffinity || {},
    rules: p.rules || [], signals: p.signals || 0, rise: p.rise ?? 50, tasted: [],
  }
  return { ok: true, starter, version: file.version, olderVersion: file.version < DOUGH_VERSION }
}

/** Trigger a real browser download of the .dough file (no network). */
export function downloadDough(file: DoughFile, filename: string) {
  const blob = new Blob([doughString(file)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
