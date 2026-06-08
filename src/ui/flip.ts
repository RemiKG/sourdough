/* ============================================================
   FLIP "rising dough" reorder  (the animation that sells the name)
   ------------------------------------------------------------
   First → Last → Invert → Play, animating transform + opacity only (compositor,
   60fps). Decelerate easing, 300–400ms, ~40–80ms stagger so risen items cascade
   up; a 1→1.03→1 proofing overshoot on landing; a gold glow that animates its
   opacity. prefers-reduced-motion / motion-off → instant reorder + a brief
   opacity & glow flash, no translate/scale.
   ============================================================ */
import { prefersReducedMotion } from './dom'

export interface FlipItem {
  id: number
  node: HTMLElement
  rose: boolean
  sank: boolean
}

export function flipReorder(list: HTMLElement, ordered: FlipItem[], reducedMotion: boolean): Promise<void> {
  const reduce = reducedMotion || prefersReducedMotion()

  // FIRST — record current positions
  const first = new Map<number, number>()
  for (const it of ordered) first.set(it.id, it.node.getBoundingClientRect().top)

  // reorder the DOM
  for (const it of ordered) list.appendChild(it.node)

  if (reduce) {
    for (const it of ordered) {
      it.node.style.transform = ''
      it.node.style.transition = ''
      if (it.rose) flash(it.node)
      if (it.sank) it.node.classList.add('rsank')
    }
    return Promise.resolve()
  }

  // LAST — record new positions, INVERT
  const inverts: { it: FlipItem; dy: number }[] = []
  for (const it of ordered) {
    const last = it.node.getBoundingClientRect().top
    const dy = (first.get(it.id) ?? last) - last
    it.node.style.transition = 'none'
    it.node.style.transform = `translateY(${dy}px)`
    inverts.push({ it, dy })
  }

  // force reflow so the inverted transforms commit
  void list.offsetHeight

  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        let maxDelay = 0
        // cascade from the top
        const sorted = [...inverts].sort((a, b) => a.it.node.offsetTop - b.it.node.offsetTop)
        sorted.forEach(({ it }, i) => {
          const delay = Math.min(i * 55, 600)
          maxDelay = Math.max(maxDelay, delay)
          it.node.style.transition = `transform var(--dur-flip) var(--ease-decel) ${delay}ms`
          it.node.style.transform = 'translateY(0)'
          const onEnd = () => {
            it.node.style.transition = ''
            it.node.style.transform = ''
            if (it.rose) {
              it.node.classList.add('proofing')
              flash(it.node)
              setTimeout(() => it.node.classList.remove('proofing'), 520)
            }
            if (it.sank) it.node.classList.add('rsank')
            it.node.removeEventListener('transitionend', onEnd)
          }
          it.node.addEventListener('transitionend', onEnd)
        })
        setTimeout(resolve, maxDelay + 460)
      })
    })
  })
}

function flash(node: HTMLElement) {
  node.classList.remove('glow-land')
  void node.offsetWidth
  node.classList.add('glow-land')
  setTimeout(() => node.classList.remove('glow-land'), 950)
}
