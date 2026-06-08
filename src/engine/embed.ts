/* ============================================================
   SOURDOUGH · On-device text embedding
   ------------------------------------------------------------
   A compact, deterministic, ZERO-NETWORK text embedder built on the
   classic "hashing trick": character n-grams + token unigrams are hashed
   into a fixed-width vector and L2-normalised. Cosine over these vectors is
   real text similarity — it loads instantly and runs identically on any
   machine, with a literal `network: 0`.

   In the production extension this module is swapped for quantized
   all-MiniLM-L6-v2 (transformers.js / ONNX on WebGPU) behind the exact same
   `embed()` / `cosine()` interface. Everything downstream — the taste vector,
   the scorer, the "why" — is identical regardless of which embedder backs it.
   ============================================================ */

export const EMBED_DIM = 256

// FNV-1a 32-bit — small, fast, well-distributed. Deterministic across runs.
function fnv1a(str: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'is', 'are',
  'with', 'your', 'you', 'it', 'its', 'this', 'that', 'how', 'why', 'what',
  'by', 'at', 'as', 'be', 'from', 'we', 'i', 'my',
])

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'+\-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
}

/** Character trigrams of a token, padded so word-edges matter. */
function trigrams(token: string): string[] {
  const t = `#${token}#`
  const grams: string[] = []
  for (let i = 0; i < t.length - 2; i++) grams.push(t.slice(i, i + 3))
  return grams
}

/**
 * Embed free text into a unit-length EMBED_DIM vector.
 * Tokens get full weight; their trigrams get partial weight (captures
 * morphology so "ferment" ~ "fermentation", "bake" ~ "baking").
 */
export function embed(text: string): Float32Array {
  const v = new Float32Array(EMBED_DIM)
  const tokens = tokenize(text)
  for (const tok of tokens) {
    const hi = fnv1a(tok) % EMBED_DIM
    const sign = fnv1a(tok, 0x2a) & 1 ? 1 : -1
    v[hi] += sign * 1.0
    for (const g of trigrams(tok)) {
      const gi = fnv1a(g, 0x9e37) % EMBED_DIM
      const gs = fnv1a(g, 0x85eb) & 1 ? 1 : -1
      v[gi] += gs * 0.45
    }
  }
  return l2normalize(v)
}

export function l2normalize(v: Float32Array): Float32Array {
  let s = 0
  for (let i = 0; i < v.length; i++) s += v[i] * v[i]
  const n = Math.sqrt(s) || 1
  for (let i = 0; i < v.length; i++) v[i] /= n
  return v
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let d = 0
  for (let i = 0; i < a.length; i++) d += a[i] * b[i]
  return d
}

/** Mean of unit vectors, re-normalised — the running centroid for a taste vector. */
export function centroid(vectors: Float32Array[]): Float32Array {
  const v = new Float32Array(EMBED_DIM)
  if (vectors.length === 0) return v
  for (const vec of vectors) for (let i = 0; i < EMBED_DIM; i++) v[i] += vec[i]
  for (let i = 0; i < EMBED_DIM; i++) v[i] /= vectors.length
  return l2normalize(v)
}

/** Online update of a taste centroid toward (or away from) a new sample. */
export function nudgeVector(taste: Float32Array, sample: Float32Array, rate: number): Float32Array {
  const v = new Float32Array(EMBED_DIM)
  for (let i = 0; i < EMBED_DIM; i++) v[i] = taste[i] * (1 - rate) + sample[i] * rate
  return l2normalize(v)
}

export function serializeVec(v: Float32Array): number[] {
  return Array.from(v, (x) => Math.round(x * 1e4) / 1e4)
}
export function deserializeVec(a: number[]): Float32Array {
  return Float32Array.from(a)
}
