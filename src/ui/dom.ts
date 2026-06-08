/* Tiny DOM helpers — keep the UI framework-free and the markup close to the
   hand-authored mockups. */

export const BASE = import.meta.env.BASE_URL
/** Resolve a bundled public asset path (works under any deploy sub-path). */
export const asset = (p: string) => BASE + p.replace(/^\//, '')

type Props = Record<string, any>

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k === 'class') node.className = v
    else if (k === 'html') node.innerHTML = v
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v)
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v)
    else if (k === 'dataset') Object.assign(node.dataset, v)
    else if (k in node && k !== 'list') (node as any)[k] = v
    else node.setAttribute(k, String(v))
  }
  for (const c of children) {
    if (c == null || c === false) continue
    node.append(c instanceof Node ? c : document.createTextNode(String(c)))
  }
  return node
}

/** Build a node from an HTML string (single root). */
export function fromHTML<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild as T
}

export function clear(node: Element) {
  while (node.firstChild) node.removeChild(node.firstChild)
}

export function qs<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(sel)
}
export function qsa<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(sel))
}

/** The reusable inline wordmark lockup with the boule "o". */
export function wordmark(fontSize = 18): string {
  return `<span class="sd-wordmark" style="font-size:${fontSize}px">S<span class="ob">o<img src="${asset(
    'art/wordmark/boule.svg',
  )}" alt=""></span>urdough</span>`
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}
