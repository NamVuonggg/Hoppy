// Shared by the browser tests: launches a full Chromium with Hoppy loaded, and reads what the worker has kept.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

let chromium
try { ({ chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')) } catch {}

const dist = path.resolve(__dirname, '../../dist')
const exe = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const shots = process.env.HOPPY_SCREENSHOTS

/** Why a browser test is skipped (undefined when it can run): never a pass in disguise */
const skipReason = !chromium || !exe || !fs.existsSync(path.join(dist, 'sidepanel.html')) || !fs.existsSync(path.join(dist, 'select.js'))
  ? 'Requires a build, Playwright and a full Chromium (PLAYWRIGHT_MODULE, PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)'
  : false

/**
 * Launches Chromium in a temp profile with Hoppy loaded. `hosts: true` loads a COPY of the build whose manifest also lists every page (`<all_urls>`)
 * as host permissions: a shortcut press (which would grant `activeTab`) cannot be sent from outside, and with the host permission
 * the very same capture code runs for real. Everything else is the shipped build.
 */
async function launch({ hosts = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hoppy-test-'))
  let ext = dist
  if (hosts) {
    ext = path.join(tmp, 'ext')
    fs.cpSync(dist, ext, { recursive: true })
    const file = path.join(ext, 'manifest.json')
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
    manifest.host_permissions = ['<all_urls>']
    fs.writeFileSync(file, JSON.stringify(manifest))
  }
  const context = await chromium.launchPersistentContext(path.join(tmp, 'profile'), {
    executablePath: exe,
    headless: false,
    args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  })
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
  const id = new URL(worker.url()).host
  const close = async () => { await context.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
  return { context, worker, id, close }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Polls `read` until `ok(value)` holds */
async function until(read, ok, what = 'the expected state') {
  let last
  for (let i = 0; i < 80; i++) { last = await read(); if (ok(last)) return last; await sleep(100) }
  throw new Error(`never reached ${what}: ${JSON.stringify(last)}`)
}

/** The kept screenshots, newest first (no pictures, only their facts) */
const allShots = (worker) => worker.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('hoppy', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('shots', { keyPath: 'id' })
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const q = open.result.transaction('shots').objectStore('shots').getAll()
    q.onsuccess = () => resolve(q.result.sort((a, b) => b.createdAt - a.createdAt).map((s) => ({ id: s.id, width: s.width, height: s.height, source: s.source, host: s.host, bytes: s.image.size, type: s.image.type, edited: !!s.original, thumbType: s.thumb.type })))
  }
}))

/** The colour of pixels of a kept picture: `points` are [x, y] pairs; `which` is 'image' or 'original' */
const pixels = (worker, id, points, which = 'image') => worker.evaluate(({ id, points, which }) => new Promise((resolve, reject) => {
  const open = indexedDB.open('hoppy', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const q = open.result.transaction('shots').objectStore('shots').get(id)
    q.onsuccess = async () => {
      const bitmap = await createImageBitmap(q.result[which])
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      resolve(points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]))
    }
  }
}), { id, points, which })

/** Adds a screenshot to the store from the page, as the panel would. `kind`: "stripes" (white with a patch of 1 px black / white stripes) or "solid" (`color`) */
const seed = (page, { w, h, kind = 'solid', color = '#000000', source = 'paste', host }) => page.evaluate(async ({ w, h, kind, color, source, host }) => {
  const make = async (width, height, type) => {
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = kind === 'stripes' ? '#ffffff' : color
    ctx.fillRect(0, 0, width, height)
    if (kind === 'stripes') { ctx.fillStyle = '#000000'; for (let x = 300; x < 500; x += 2) ctx.fillRect(x * (width / w), 250 * (height / h), 1, 100 * (height / h)) }
    return canvas.convertToBlob({ type })
  }
  const image = await make(w, h, 'image/png')
  const thumb = await make(Math.min(w, 360), Math.round(h * Math.min(1, 360 / w)), 'image/webp')
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('hoppy', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('shots', { keyPath: 'id' })
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  const id = crypto.randomUUID()
  await new Promise((resolve, reject) => {
    const tx = db.transaction('shots', 'readwrite')
    tx.objectStore('shots').put({ id, createdAt: Date.now(), width: w, height: h, source, host, image, thumb })
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  await chrome.storage.local.set({ 'hoppy.rev': `${Date.now()}-${Math.random()}` })
  return id
}, { w, h, kind, color, source, host })

/** Puts a gradient picture (a one-pixel black dot at `dot`) on the clipboard, as a screenshot tool would: two of them differ by that dot alone */
const writeGradient = (page, dot) => page.evaluate(async (dot) => {
  const c = new OffscreenCanvas(600, 400); const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, 600, 400); g.addColorStop(0, '#ff3300'); g.addColorStop(1, '#0033ff')
  x.fillStyle = g; x.fillRect(0, 0, 600, 400)
  x.fillStyle = '#000000'; x.fillRect(dot[0], dot[1], 1, 1)
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': await c.convertToBlob({ type: 'image/png' }) })])
}, dot)

module.exports = { writeGradient, chromium, dist, exe, shots, skipReason, launch, sleep, until, allShots, pixels, seed }
