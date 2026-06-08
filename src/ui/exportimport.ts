/* ============================================================
   SOURDOUGH · S7 — Own it & carry it (export / import the .dough file)
   ============================================================ */
import { el, asset } from './dom'
import { icon } from './icons'
import { store } from '../engine/store'
import { buildDough, downloadDough, doughSizeKB, parseDough, DOUGH_VERSION } from '../engine/starterfile'
import { toast } from './toast'

export function openExport() {
  import('./app').then(async ({ app }) => {
    const a = store.active()
    const card = el('div', { class: 'exwrap' })
    const dough = await buildDough(a, Date.now())
    const size = doughSizeKB(dough)
    const fname = `${a.name.toLowerCase().replace(/\s+/g, '-')}-starter.dough`
    const ruleCount = a.rules.length
    card.innerHTML = `
      <div class="head">
        <span class="sd-eyebrow">own it &amp; carry it</span>
        <h1>Your taste is a file, not a subscription</h1>
        <p>Export your starter — taste, rules, and weights — as one versioned, integrity-checked file. Back it up, or carry it to a fresh browser and the feed knows you the moment you import it. No server, no cold start.</p>
      </div>
      <div class="excols">
        <div class="excard">
          <h2>Export starter</h2>
          <p class="sub">Everything your ${a.name} starter has learned, in a file only you hold.</p>
          <div class="exfile">
            <div class="ic"><img src="${asset('art/wordmark/boule.svg')}" width="30" height="30" alt=""></div>
            <div>
              <div class="nm">${fname}</div>
              <div class="meta">v${DOUGH_VERSION} · ${size} · created just now</div>
            </div>
          </div>
          <div class="excontents">
            <div class="row">${icon('check', 15)} taste vector <b>256-d, on-device</b></div>
            <div class="row">${icon('check', 15)} taste-rules <b>${ruleCount}</b></div>
            <div class="row">${icon('check', 15)} scorer weights <b>6</b></div>
          </div>
          <div class="exsigned">${icon('shield', 12)} SHA-256 integrity check · versioned</div>
          <div class="exbtnrow"><button class="sd-btn sd-btn--primary" id="ex-go">${icon('export', 16)} Export starter (.dough)</button></div>
        </div>
        <div class="excard">
          <h2>Import a starter</h2>
          <p class="sub">New machine, fresh profile? Drop your file in and skip the cold start.</p>
          <div class="exdrop" id="ex-drop">
            ${icon('import', 30, { stroke: 'var(--ink-faint)' })}
            <div class="big">Drop a .dough file here</div>
            <div class="sm">or <u id="ex-browse">browse</u> — it never leaves your machine</div>
          </div>
          <div class="expayoff">
            ${icon('sparkle', 18, { stroke: '#C2842A' })}
            <div><b>Cold-start, solved.</b> Re-import and your feed re-ranks correctly on the very first scroll — no weeks of re-warming.</div>
          </div>
          <div class="exbtnrow"><button class="sd-btn" id="ex-choose">Choose a file…</button></div>
          <input type="file" id="ex-file" accept=".dough,application/json" style="display:none">
        </div>
      </div>
      <div class="extruth">Your algorithm is a file <span class="am">you own</span> — not a service you rent.</div>`

    card.querySelector('#ex-go')!.addEventListener('click', async () => {
      const fresh = await buildDough(store.active(), Date.now())
      downloadDough(fresh, fname)
      toast('Jarred and downloaded. That file is your algorithm — keep it somewhere safe.', { icon: icon('export', 15) })
    })

    const fileInput = card.querySelector<HTMLInputElement>('#ex-file')!
    const pick = () => fileInput.click()
    card.querySelector('#ex-choose')!.addEventListener('click', pick)
    card.querySelector('#ex-browse')!.addEventListener('click', pick)
    fileInput.addEventListener('change', () => { if (fileInput.files?.[0]) readFile(fileInput.files[0]) })

    const drop = card.querySelector<HTMLElement>('#ex-drop')!
    ;['dragenter', 'dragover'].forEach((ev) =>
      drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over') }),
    )
    ;['dragleave', 'drop'].forEach((ev) =>
      drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over') }),
    )
    drop.addEventListener('drop', (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0]
      if (f) readFile(f)
    })

    async function readFile(file: File) {
      const text = await file.text()
      const res = await parseDough(text, () => 'imp-' + Date.now().toString(36))
      if (!res.ok || !res.starter) {
        toast(res.error ?? 'That doesn’t look like a starter file.', { icon: icon('x', 15), force: true })
        return
      }
      store.importStarter(res.starter)
      toast(
        res.olderVersion
          ? 'Imported (from an older Sourdough) — your feed already knows you.'
          : 'Imported. Your feed already knows you — no cold start.',
        { icon: icon('check', 15) },
      )
      import('./app').then(({ app }) => app.closeAllOverlays())
    }

    app.openOverlay(card)
  })
}
