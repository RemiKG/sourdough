/* Inline SVG icon set — monochrome, stroke:currentColor, round caps/joins.
   Ported from the mockups so the line weight stays uniform. No emoji in chrome. */

interface Spec { vb: string; sw: number; body: string }

const ICONS: Record<string, Spec> = {
  steer: { vb: '0 0 20 20', sw: 1.7, body: '<path d="M4 5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H8l-3 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>' },
  why: { vb: '0 0 20 20', sw: 1.8, body: '<circle cx="9" cy="9" r="5"/><line x1="12.8" y1="12.8" x2="17" y2="17"/>' },
  fork: { vb: '0 0 20 20', sw: 1.8, body: '<circle cx="6" cy="5" r="1.9"/><circle cx="6" cy="15" r="1.9"/><circle cx="14" cy="9" r="1.9"/><path d="M6 6.9v6.2M6 11c0-3 2.2-2 6-2"/>' },
  export: { vb: '0 0 20 20', sw: 1.8, body: '<path d="M10 3v9m0 0l-3.4-3.4M10 12l3.4-3.4"/><path d="M4.5 15.5h11"/>' },
  import: { vb: '0 0 20 20', sw: 1.6, body: '<path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5"/><path d="M4 13v2.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V13"/>' },
  sliders: { vb: '0 0 20 20', sw: 1.8, body: '<line x1="4" y1="7" x2="16" y2="7"/><circle cx="8" cy="7" r="2.2" fill="var(--surface)"/><line x1="4" y1="13" x2="16" y2="13"/><circle cx="13" cy="13" r="2.2" fill="var(--surface)"/>' },
  chevronRight: { vb: '0 0 20 20', sw: 1.9, body: '<path d="M8 5l5 5-5 5"/>' },
  chevronDown: { vb: '0 0 20 20', sw: 2, body: '<path d="M5 8l5 5 5-5"/>' },
  shield: { vb: '0 0 20 20', sw: 2, body: '<path d="M10 2.5l6 2.5v4c0 4-2.7 6.8-6 8.5-3.3-1.7-6-4.5-6-8.5v-4z"/><path d="M7.5 10l1.8 1.8L13 8"/>' },
  cloudOff: { vb: '0 0 24 24', sw: 1.8, body: '<path d="M6.5 17a3.5 3.5 0 0 1 0-7 5 5 0 0 1 9.5-1.5"/><path d="M16 11a3.2 3.2 0 0 1 1 6.2"/><path d="M4 4l16 16"/>' },
  sparkle: { vb: '0 0 20 20', sw: 1.8, body: '<path d="M10 2l2.2 4.6 5 .7-3.6 3.5.9 5L10 13.9 5.5 15.8l.9-5L2.8 7.3l5-.7z"/>' },
  clock: { vb: '0 0 20 20', sw: 1.8, body: '<path d="M10 3a7 7 0 1 0 7 7"/><path d="M10 6v4l3 2"/>' },
  check: { vb: '0 0 20 20', sw: 2.2, body: '<path d="M4 10.5l4 4 8-9"/>' },
  plus: { vb: '0 0 20 20', sw: 2, body: '<path d="M10 4v12M4 10h12"/>' },
  puzzle: { vb: '0 0 20 20', sw: 1.6, body: '<path d="M8 3h4v2a2 2 0 0 0 4 0V3h1v4h-2a2 2 0 0 0 0 4h2v4h-4v-1a2 2 0 0 0-4 0v1H4V8h1a2 2 0 0 0 0-4H4"/>' },
  shield2: { vb: '0 0 20 20', sw: 2, body: '<path d="M10 2.5l6 2.5v4c0 4-2.7 6.8-6 8.5-3.3-1.7-6-4.5-6-8.5v-4z"/><path d="M7.5 10l1.8 1.8L13 8"/>' },
  x: { vb: '0 0 20 20', sw: 2, body: '<path d="M5 5l10 10M15 5L5 15"/>' },
  trash: { vb: '0 0 20 20', sw: 1.8, body: '<path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/>' },
  undo: { vb: '0 0 20 20', sw: 1.9, body: '<path d="M7 8H4V5M4 8a7 7 0 1 1-1.5 4.3"/>' },
  bolt: { vb: '0 0 20 20', sw: 1.6, body: '<path d="M11 2L4 11h5l-1 7 7-9h-5z"/>' },
}

export function icon(name: keyof typeof ICONS | string, size = 16, opts: { stroke?: string; fill?: string } = {}): string {
  const s = ICONS[name]
  if (!s) return ''
  const stroke = opts.stroke ?? 'currentColor'
  const fill = opts.fill ?? 'none'
  return `<svg width="${size}" height="${size}" viewBox="${s.vb}" fill="${fill}" stroke="${stroke}" stroke-width="${s.sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s.body}</svg>`
}
