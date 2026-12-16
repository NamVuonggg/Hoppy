import { loadSettings, uiLanguage } from './lib/settings'
import { tr } from './lib/tr'

/**
 * The area picker, put on the page by the worker when you start an area capture (`dist/select.js`, injected on demand: Hoppy
 * runs nothing on a page you did not capture from). A dim layer over the page, a crosshair, drag to pick, Esc to cancel. It
 * leaves the page before it says what was picked, so the picker itself is not in the screenshot. Everything is drawn inside a
 * closed shadow root, so the page's own CSS cannot touch it and it cannot touch the page's.
 */
declare global { interface Window { __hoppyPicker?: () => void } }

;(async () => {
  window.__hoppyPicker?.() // a second press while one is up: take the old one away first
  const lang = uiLanguage(await loadSettings(), navigator.language)

  const host = document.createElement('div')
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;'
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `
    <style>
      :host { all: initial }
      .layer { position: fixed; inset: 0; cursor: crosshair; background: rgba(8, 9, 10, 0.35); font: 13px/1.4 system-ui, sans-serif; user-select: none }
      .box { position: fixed; display: none; border: 2px solid #4ade80; box-sizing: border-box; box-shadow: 0 0 0 100vmax rgba(8, 9, 10, 0.45); pointer-events: none }
      .size { position: absolute; left: -2px; top: calc(100% + 6px); padding: 2px 6px; border-radius: 6px; background: #0f1011; color: #f7f8f8; font-size: 12px; white-space: nowrap }
      .hint { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; align-items: center; padding: 6px 8px 6px 14px; border-radius: 999px; background: #0f1011; color: #f7f8f8; box-shadow: 0 4px 16px rgba(0,0,0,.35); cursor: default }
      .hint button { all: unset; cursor: pointer; padding: 3px 10px; border-radius: 999px; background: #23252a; font-size: 12px }
      .hint button:hover { background: #34343a }
    </style>
    <div class="layer" data-layer>
      <div class="box" data-box><span class="size" data-size></span></div>
      <div class="hint" data-hint><span data-text></span><button data-cancel type="button"></button></div>
    </div>`
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const layer = $('[data-layer]')
  const box = $('[data-box]')
  const size = $('[data-size]')
  $('[data-text]').textContent = tr(lang, 'select.hint')
  $('[data-cancel]').textContent = tr(lang, 'select.cancel')
  document.documentElement.append(host)

  let from: { x: number; y: number } | null = null
  let area: { x: number; y: number; w: number; h: number } | null = null

  const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

  function close(): void {
    window.__hoppyPicker = undefined
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('wheel', stop, true)
    host.remove()
  }
  function cancel(): void {
    close()
    void chrome.runtime.sendMessage({ type: 'hoppy:cancel' })
  }
  async function finish(picked: NonNullable<typeof area>): Promise<void> {
    close()
    await frames() // the picker is gone from the screen before the screenshot is taken
    await new Promise((resolve) => setTimeout(resolve, 60))
    await chrome.runtime.sendMessage({ type: 'hoppy:region', area: picked, viewport: { w: window.innerWidth, h: window.innerHeight } })
  }
  const stop = (event: Event) => { event.preventDefault(); event.stopPropagation() }
  function onKey(event: KeyboardEvent): void {
    stop(event)
    if (event.isTrusted && event.key === 'Escape') cancel()
  }
  window.__hoppyPicker = close

  layer.addEventListener('pointerdown', (event) => {
    if (!event.isTrusted || event.button !== 0 || (event.target as HTMLElement).closest('[data-hint]')) return
    layer.setPointerCapture(event.pointerId)
    from = { x: event.clientX, y: event.clientY }
    area = null
  })
  layer.addEventListener('pointermove', (event) => {
    if (!from) return
    const x = Math.min(from.x, event.clientX)
    const y = Math.min(from.y, event.clientY)
    area = { x, y, w: Math.abs(event.clientX - from.x), h: Math.abs(event.clientY - from.y) }
    box.style.cssText = `display:block;left:${x}px;top:${y}px;width:${area.w}px;height:${area.h}px`
    size.textContent = `${Math.round(area.w)} × ${Math.round(area.h)}`
    $('[data-hint]').style.display = 'none'
  })
  layer.addEventListener('pointerup', (event) => {
    if (!event.isTrusted) return
    const picked = area
    from = null
    area = null
    box.style.display = 'none'
    $('[data-hint]').style.display = ''
    if (picked && picked.w >= 8 && picked.h >= 8) void finish(picked) // a click or a twitch picks nothing: the picker stays
  })
  $('[data-cancel]').addEventListener('click', cancel)
  layer.addEventListener('contextmenu', stop)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('wheel', stop, { capture: true, passive: false })
})()
