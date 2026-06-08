/* Headless sanity check for the ranker — run: npx tsx scripts/rank-check.ts */
import { SNAPSHOT } from '../src/data/snapshot'
import { makeEveryday, makeWork, makeSunday, scoreAll, learn, applyRules, topDrivers } from '../src/engine/ranker'

function show(label: string, s: ReturnType<typeof makeEveryday>) {
  const { scored } = scoreAll(s)
  console.log(`\n=== ${label} · rise ${s.rise}% · weights ` +
    `taste=${s.weights.taste_sim.toFixed(2)} long=${s.weights.long_form.toFixed(2)} cv=${s.weights.comment_velocity.toFixed(2)} ===`)
  scored.slice(0, 10).forEach((sc) => {
    const arrow = sc.direction === 'rose' ? '▲' : sc.direction === 'sank' ? '▼' : '·'
    console.log(
      `#${String(sc.newRank).padStart(2)} (was #${String(sc.post.originalRank).padStart(2)}) ` +
      `${arrow}${String(sc.delta).padStart(3)}  score=${sc.displayScore.toFixed(2)}  ${sc.post.title.slice(0, 52)}`,
    )
  })
  console.log('  bottom 6:')
  scored.slice(-6).forEach((sc) => {
    const arrow = sc.direction === 'rose' ? '▲' : sc.direction === 'sank' ? '▼' : '·'
    console.log(`#${String(sc.newRank).padStart(2)} ${arrow}${String(sc.delta).padStart(3)}  score=${sc.displayScore.toFixed(2)}  ${sc.post.title.slice(0, 48)}`)
  })
}

const ev = makeEveryday()
show('EVERYDAY (initial)', ev)

// reconciliation check on the #1 post
const { scored } = scoreAll(ev)
const top = scored[0]
const sum = top.contributions.reduce((a, c) => a + c.value, 0)
console.log(`\nReconcile #1: baseline 0.50 + Σcontrib ${sum.toFixed(3)} = ${(0.5 + sum).toFixed(3)} (score ${top.displayScore.toFixed(3)})`)
console.log('top drivers:', topDrivers(top).map((c) => `${c.label} ${c.value >= 0 ? '+' : ''}${c.value.toFixed(2)}`).join(', '))

// learning: thumbs-up a buried indie post a few times, watch a weight move
const buried = SNAPSHOT.find((p) => p.title.includes('mechanical keyboard'))!
console.log('\nLearning test — like the keyboard-firmware post 3×:')
for (let i = 0; i < 3; i++) {
  const wc = learn(ev, buried, 1)
  if (wc) console.log(`  moved ${wc.label}: ${wc.old.toFixed(3)} → ${wc.next.toFixed(3)}`)
}

// steer: "less doomscroll, more long-form cooking"
const ev2 = makeEveryday()
console.log('\nSteer test — long-form ▲, cooking ▲, rage-bait ▼:')
const head = applyRules(ev2, [
  { id: 't1', label: 'long-form ▲', topic: 'long-form', dir: 'up' },
  { id: 't2', label: 'cooking ▲', topic: 'cooking', dir: 'up' },
  { id: 't3', label: 'rage-bait ▼', topic: 'rage-bait', dir: 'down' },
])
console.log('  headline weight move:', head ? `${head.label} ${head.old.toFixed(2)} → ${head.next.toFixed(2)}` : 'none')

show('WORK', makeWork())
show('SUNDAY', makeSunday())
