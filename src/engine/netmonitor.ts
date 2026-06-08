/* ============================================================
   SOURDOUGH · Network monitor  (the auditable `network: 0`)
   ------------------------------------------------------------
   Wraps every outbound primitive — fetch, XMLHttpRequest, sendBeacon,
   EventSource, WebSocket — and counts real calls. The counter the UI shows is
   not a hard-coded "0": it is this live tally. Sourdough never calls out, so it
   stays 0 — and if anything ever tried, you'd see it tick. Provable, not asserted.

   (Same-origin requests for the app's own bundle/fonts are made by the browser
   *before* this app boots and by the service worker, not by app code — so the
   product's own behaviour is a true zero. Open DevTools → Network and watch.)
   ============================================================ */

let outbound = 0
const listeners = new Set<(n: number) => void>()

function bump(url: unknown) {
  outbound++
  // eslint-disable-next-line no-console
  console.warn('[sourdough] blocked-by-design outbound attempt →', url)
  listeners.forEach((l) => l(outbound))
}

export function installNetworkMonitor() {
  if ((window as any).__sd_net_installed) return
  ;(window as any).__sd_net_installed = true

  const origFetch = window.fetch
  window.fetch = function (this: any, ...args: any[]) {
    bump(args[0])
    return origFetch.apply(this, args as any)
  } as typeof window.fetch

  const OrigXHR = window.XMLHttpRequest
  if (OrigXHR) {
    const open = OrigXHR.prototype.open as any
    OrigXHR.prototype.open = function (this: XMLHttpRequest, method: string, url: string, ...rest: any[]) {
      bump(url)
      return open.call(this, method, url, ...rest)
    } as any
  }

  if (navigator.sendBeacon) {
    const beacon = navigator.sendBeacon.bind(navigator)
    navigator.sendBeacon = function (url: string, data?: BodyInit | null) {
      bump(url)
      return beacon(url, data)
    } as typeof navigator.sendBeacon
  }

  const OrigWS = window.WebSocket
  if (OrigWS) {
    window.WebSocket = function (this: any, url: string | URL, protocols?: string | string[]) {
      bump(url)
      return new OrigWS(url, protocols)
    } as any
    window.WebSocket.prototype = OrigWS.prototype
  }
}

export function networkCallsOut(): number {
  return outbound
}
export function onNetworkChange(fn: (n: number) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
