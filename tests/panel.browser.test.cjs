// The side panel in a real Chromium (loaded as a tab at 400 px, the panel's width): the list, adding by paste / drop / clipboard,
// dragging a screenshot out, copy, delete, the editor (box, highlight, blur, text, colours, undo, cancel, back to the original,
// checked on the real pixels that end up in the file), the settings, and the failures the panel must say.
// Needs a build, Playwright and a full Chromium:
//   PLAYWRIGHT_MODULE=… PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=… node --test tests/panel.browser.test.cjs   (after npm run build)
// HOPPY_SCREENSHOTS=<folder> saves pictures to look at.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { skipReason, launch, until, allShots, pixels, seed, writeGradient, shots: shotsDir, sleep } = require('./helpers/browser.cjs')

const near = (got, want, tol = 12) => got.slice(0, 3).every((v, i) => Math.abs(v - want[i]) <= tol)
const RED = [0xe5, 0x32, 0x2d]
const BLUE = [0x25, 0x63, 0xeb]
const WHITE = [255, 255, 255]

test('the panel: list, adding, dragging out, editing, settings', { skip: skipReason, timeout: 300000 }, async (t) => {
  const { context, worker, id, close } = await launch()
  t.after(close)

  const page = await context.newPage()
  await page.setViewportSize({ width: 400, height: 900 })
  await page.goto(`chrome-extension://${id}/sidepanel.html`)
  await page.bringToFront()
  await page.locator('[data-gallery]').waitFor()
  const toast = (text) => page.locator('[data-sonner-toast]').filter({ hasText: text })
  const photo = async (name) => { if (shotsDir) { fs.mkdirSync(shotsDir, { recursive: true }); await page.screenshot({ path: path.join(shotsDir, `${name}.png`), fullPage: true }) } }
  const count = () => page.locator('[data-shot]').count()
  const clearAll = async () => {
    await worker.evaluate(() => new Promise((resolve) => { const o = indexedDB.open('hoppy', 1); o.onsuccess = () => { const tx = o.result.transaction('shots', 'readwrite'); tx.objectStore('shots').clear(); tx.oncomplete = async () => { await chrome.storage.local.set({ 'hoppy.rev': `${Date.now()}-${Math.random()}` }); resolve() } } }))
    await until(count, (n) => n === 0, 'an empty list')
  }
  /** Seeds a white 600 × 400 picture with a striped patch, opens it in the editor */
  const edit = async () => {
    const shotId = await seed(page, { w: 600, h: 400, kind: 'stripes' })
    await page.locator(`[data-shot="${shotId}"] [data-act="edit"]`).click()
    await page.locator('[data-canvas]').waitFor()
    await sleep(150)
    return shotId
  }
  /** A point on the canvas given as a fraction of its width / height, in page coordinates */
  const at = async (fx, fy) => { const b = await page.locator('[data-canvas]').boundingBox(); return { x: b.x + fx * b.width, y: b.y + fy * b.height } }
  const drag = async (a, b) => { const p = await at(...a); const q = await at(...b); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2); await page.mouse.move(q.x, q.y); await page.mouse.up() }
  /** Puts a small picture of one colour on the clipboard, as the computer's own screenshot tool would */
  const writeClipboard = (color) => page.evaluate(async (color) => {
    const c = new OffscreenCanvas(80, 60); const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 80, 60)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': await c.convertToBlob({ type: 'image/png' }) })])
  }, color)
  const done = async () => { await page.locator('[data-act="done"]').click(); await page.locator('[data-gallery]').waitFor() }
  
  await t.test('it fits the side panel at 400 px and at the narrowest, 320 px: the list, the editor and the settings', async () => {
    await seed(page, { w: 1200, h: 800, kind: 'stripes', host: 'a-very-long-host-name.example.com' })
    await page.locator('[data-shot]').first().waitFor()
    const wide = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && !el.closest('[data-sonner-toaster]') }).slice(0, 5).map((el) => `${el.tagName}.${String(el.className).slice(0, 40)}`))
    for (const width of [400, 320]) {
      await page.setViewportSize({ width, height: 900 })
      assert.deepEqual(await wide(), [], `list at ${width}px`)
      await page.locator('[data-act="edit"]').first().click()
      await page.locator('[data-canvas]').waitFor()
      assert.deepEqual(await wide(), [], `editor at ${width}px`)
      await page.locator('[data-act="cancel"]').click()
      await page.locator('[data-open-settings]').click()
      await page.locator('[data-settings]').waitFor()
      assert.deepEqual(await wide(), [], `settings at ${width}px`)
      await page.locator('[data-back]').click()
      await page.locator('[data-gallery]').waitFor()
    }
    await page.setViewportSize({ width: 400, height: 900 })
    await clearAll()
  })

  await t.test('with nothing kept the panel says how to get a screenshot in, the mascot loads, and the shortcut is shown', async () => {
    assert.equal(await page.locator('[data-empty]').count(), 1)
    assert.ok(await page.locator('[data-empty] img').evaluate((i) => i.complete && i.naturalWidth > 0), 'the mascot really loads')
    assert.ok(await page.locator('header img').evaluate((i) => i.complete && i.naturalWidth > 0))
    assert.equal(await page.locator('[data-wordmark]').innerText(), 'Hoppy.')
    assert.ok((await page.locator('[data-keys]').innerText()).length > 0, 'Chrome\'s own text for the shortcut')
    await photo('panel-empty')
  })

  await t.test('a pasted image is added (Ctrl+V anywhere in the panel); a paste with no image does nothing', async () => {
    await page.evaluate(async () => {
      const c = new OffscreenCanvas(80, 60); const x = c.getContext('2d'); x.fillStyle = '#3366ff'; x.fillRect(0, 0, 80, 60)
      const dt = new DataTransfer()
      dt.items.add(new File([await c.convertToBlob({ type: 'image/png' })], 'x.png', { type: 'image/png' }))
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    })
    await toast('pasted').waitFor()
    const [shot] = await until(() => allShots(worker), (l) => l.length === 1)
    assert.deepEqual({ w: shot.width, h: shot.height, source: shot.source, type: shot.type }, { w: 80, h: 60, source: 'paste', type: 'image/png' })
    await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'hello'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })) })
    await sleep(300)
    assert.equal(await count(), 1)
  })

  await t.test('an image dropped on the panel is added; other files and text are not; a JPEG is kept as a PNG', async () => {
    const drop = (kind) => page.evaluate(async (kind) => {
      const dt = new DataTransfer()
      if (kind === 'jpeg') { const c = new OffscreenCanvas(90, 70); c.getContext('2d').fillRect(0, 0, 90, 70); dt.items.add(new File([await c.convertToBlob({ type: 'image/jpeg' })], 'p.jpg', { type: 'image/jpeg' })) }
      else if (kind === 'file') dt.items.add(new File(['hello'], 'a.txt', { type: 'text/plain' }))
      else dt.setData('text/plain', 'just text')
      document.querySelector('[data-gallery]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    }, kind)
    await drop('jpeg')
    await until(() => allShots(worker), (l) => l.length === 2, 'the dropped JPEG')
    const [jpeg] = await allShots(worker)
    assert.deepEqual({ w: jpeg.width, source: jpeg.source, type: jpeg.type }, { w: 90, source: 'drop', type: 'image/png' })
    await drop('file')
    await drop('text')
    await sleep(300)
    assert.equal(await count(), 2)
  })

  await t.test('the drop zone shows while a file is dragged over the panel, and not for a drag of the panel\'s own picture', async () => {
    const hint = await page.evaluate(() => {
      const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.png', { type: 'image/png' }))
      document.querySelector('[data-gallery]').dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
      return new Promise((r) => requestAnimationFrame(() => r(!!document.querySelector('[data-drop-overlay]'))))
    })
    assert.equal(hint, true)
    await page.evaluate(() => document.querySelector('[data-gallery]').dispatchEvent(new DragEvent('dragleave', { bubbles: true, relatedTarget: document.body })))
    await page.locator('[data-drop-overlay]').waitFor({ state: 'detached' })
  })

  /** Hovering a control shows its name in a tooltip (not just a title the browser may never show) */
  const tip = async (selector, text) => {
    await page.locator(selector).first().hover()
    await page.locator('[data-slot="tooltip-content"]').filter({ hasText: text }).first().waitFor({ timeout: 5000 })
    await page.mouse.move(0, 0)
    await page.locator('[data-slot="tooltip-content"]').first().waitFor({ state: 'detached', timeout: 5000 })
  }

  await t.test('every icon-only button in the list has a tooltip: paste, copy, save, delete, settings', async () => {
    assert.ok(await count() >= 1, 'a screenshot to look at')
    await tip('[data-paste]', 'Paste')
    await tip('[data-act="copy"]', 'Copy')
    await tip('[data-act="save"]', 'Save')
    await tip('[data-act="delete"]', 'Delete')
    await tip('[data-open-settings]', 'Settings')
    await photo('card-tooltip')
  })

  await t.test('dragging a screenshot out carries the whole picture as a PNG file (and a download for the desktop); dropping it back on the panel adds nothing', async () => {
    const [first] = await allShots(worker)
    const result = await page.evaluate(() => {
      const dt = new DataTransfer()
      const img = document.querySelector('[data-shot-image]')
      img.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true, cancelable: true }))
      const out = { files: [...dt.files].map((f) => ({ name: f.name, type: f.type, size: f.size })), download: dt.getData('DownloadURL'), types: [...dt.types] }
      document.querySelector('[data-gallery]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
      return out
    })
    assert.equal(result.files.length, 1)
    assert.match(result.files[0].name, /^Hoppy-\d{4}-\d{2}-\d{2}-\d{2}\.\d{2}\.\d{2}\.png$/)
    assert.equal(result.files[0].type, 'image/png')
    assert.equal(result.files[0].size, first.bytes, 'the full picture, not the small copy')
    assert.match(result.download, /^image\/png:Hoppy-.*\.png:blob:chrome-extension:\/\//)
    assert.ok(result.types.includes('application/x-hoppy-shot'))
    await sleep(300)
    assert.equal(await count(), 2, 'its own picture coming back is not added again')
    assert.equal(await page.locator('[data-shot-image]').first().getAttribute('draggable'), 'true')
  })

  await t.test('copy puts the picture on the clipboard (and says so); the clipboard then holds an image', async () => {
    await page.locator('[data-act="copy"]').first().click()
    await toast('copied').waitFor()
    const type = await page.evaluate(async () => (await navigator.clipboard.read())[0]?.types.find((t) => t.startsWith('image/')))
    assert.equal(type, 'image/png')
  })

  await t.test('a screenshot new on the clipboard is picked up when the panel is clicked into, once; the one Hoppy copied itself is not', async () => {
    const before = await count()
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await sleep(600)
    assert.equal(await count(), before, 'the picture Hoppy just copied is not taken in again')
    await page.locator('h1').click() // writing the clipboard needs a user gesture; reading does not (the manifest has clipboardRead)
    await writeClipboard('#ff00aa')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await toast('clipboard').waitFor()
    assert.equal(await count(), before + 1)
    assert.equal((await allShots(worker))[0].source, 'clipboard')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await sleep(600)
    assert.equal(await count(), before + 1, 'the same picture is added once')
  })

  await t.test('two screenshots that differ by ONE pixel are two screenshots; copying one from Hoppy and coming back does not add it again', async () => {
    await page.locator('h1').click()
    const before = await count()
    await writeGradient(page, [10, 10])
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await until(count, (n) => n === before + 1, 'the first gradient')
    await writeGradient(page, [11, 10])
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await until(count, (n) => n === before + 2, 'the second one, one pixel different: not mistaken for the first')
    await page.locator('[data-act="copy"]').first().click() // Hoppy's own copy of the newest
    await toast('copied').first().waitFor()
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await sleep(800)
    assert.equal(await count(), before + 2, 'the picture Hoppy copied itself comes back identical and is not taken in')
  })

  await t.test('a picture that is too big is refused before it is decoded: a tiny PNG that claims 20000 × 20000 pixels adds nothing and says so', async () => {
    const before = await count()
    await page.evaluate(() => {
      const b = new Uint8Array(64)
      b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
      new DataView(b.buffer).setUint32(16, 20000); new DataView(b.buffer).setUint32(20, 20000)
      const dt = new DataTransfer(); dt.items.add(new File([b], 'bomb.png', { type: 'image/png' }))
      document.querySelector('[data-gallery]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    })
    await toast('could not read this image').first().waitFor()
    await sleep(300)
    assert.equal(await count(), before)
  })

  await t.test('a file dropped where the panel does not take it (settings, editor, header) does nothing: Chrome must not open it in the panel', async () => {
    await page.locator('[data-open-settings]').click()
    await page.locator('[data-settings]').waitFor()
    const prevented = await page.evaluate(() => {
      const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.pdf', { type: 'application/pdf' }))
      const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
      document.querySelector('[data-settings]').dispatchEvent(drop)
      const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })
      document.querySelector('header').dispatchEvent(over)
      return [drop.defaultPrevented, over.defaultPrevented]
    })
    assert.deepEqual(prevented, [true, true])
    await page.locator('[data-back]').click()
    await page.locator('[data-shot-list]').waitFor()
  })

  await t.test('with the clipboard switch off nothing is picked up', async () => {
    await page.locator('[data-open-settings]').click()
    await page.locator('[data-clipboard]').click()
    await until(() => worker.evaluate(async () => (await chrome.storage.local.get('settings')).settings), (s) => s?.clipboard === false, 'the switch saved')
    await page.locator('[data-back]').click()
    await page.locator('[data-shot-list]').waitFor()
    const before = await count()
    await page.locator('h1').click()
    await writeClipboard('#00aa55')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await sleep(700)
    assert.equal(await count(), before)
    await page.locator('[data-open-settings]').click()
    await page.locator('[data-clipboard]').click() // back on
    await until(() => worker.evaluate(async () => (await chrome.storage.local.get('settings')).settings), (s) => s?.clipboard === true)
    await page.locator('[data-back]').click()
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await until(count, (n) => n === before + 1, 'the picture that was waiting on the clipboard, taken in once the switch is back on')
  })

  await t.test('deleting asks first; Cancel keeps it, Delete removes it', async () => {
    await page.locator('[data-shot-list]').waitFor()
    const before = await count()
    await page.locator('[data-act="delete"]').first().click()
    await page.getByRole('alertdialog').waitFor()
    await page.getByRole('button', { name: 'Cancel' }).click()
    assert.equal(await count(), before)
    await page.locator('[data-act="delete"]').first().click()
    await page.locator('[data-confirm]').click()
    await until(count, (n) => n === before - 1, 'one fewer')
  })

  await t.test('the capture buttons: Chrome\'s permission is asked once when a page cannot be reached, then the capture is retried; a refusal and a restricted page are said', async () => {
    await page.evaluate(() => {
      window.__sent = []; window.__perm = []; window.__grant = true
      window.__replies = [{ ok: false, error: 'permission' }, { ok: true }]
      chrome.runtime.sendMessage = async (m) => { window.__sent.push(m); return window.__replies.length ? window.__replies.shift() : { ok: true } }
      chrome.permissions.request = async (p) => { window.__perm.push(p); return window.__grant }
    })
    await page.locator('[data-capture="area"]').click()
    await until(() => page.evaluate(() => window.__sent.length), (n) => n === 2, 'the retry')
    assert.deepEqual(await page.evaluate(() => window.__perm), [{ origins: ['<all_urls>'] }])
    assert.deepEqual(await page.evaluate(() => window.__sent), [{ type: 'hoppy:capture', mode: 'area' }, { type: 'hoppy:capture', mode: 'area' }])

    await page.evaluate(() => { window.__sent = []; window.__grant = false; window.__replies = [{ ok: false, error: 'permission' }] })
    await page.locator('[data-capture="visible"]').click()
    await toast('could not capture this page').waitFor()
    assert.equal(await page.evaluate(() => window.__sent.length), 1, 'refused: no retry')

    await page.evaluate(() => { window.__replies = [{ ok: false, error: 'restricted' }] })
    await page.locator('[data-capture="area"]').click()
    await toast('does not let extensions capture').waitFor()
    await page.evaluate(() => { window.__replies = [null] })
    await page.locator('[data-capture="area"]').click()
    await toast('Try once more').waitFor()
  })

  await t.test('a failure the worker leaves in session storage is said when the panel is open, and when it opens', async () => {
    await page.evaluate(() => document.querySelectorAll('[data-sonner-toast] [data-close-button]').forEach((b) => b.click()))
    await sleep(600)
    await worker.evaluate(() => chrome.storage.session.set({ 'hoppy.notice': { code: 'restricted', at: Date.now() } }))
    await toast('does not let extensions capture').first().waitFor()
    await worker.evaluate(() => chrome.storage.session.set({ 'hoppy.notice': { code: 'failed', at: Date.now() - 60000 } }))
    await sleep(400)
    assert.equal(await toast('Try once more').count() > 1, false, 'an old notice is not shown')
    await page.reload()
    await page.locator('[data-gallery]').waitFor()
    await worker.evaluate(() => chrome.storage.session.set({ 'hoppy.notice': { code: 'failed', at: Date.now() } }))
    await page.reload()
    await toast('Try once more').first().waitFor() // left while the panel was closed: said when it opens
  })

  await t.test('the editor: a red box is the default, drawn in the picture\'s own pixels, kept as the file; the untouched picture is kept as the original', async () => {
    await clearAll()
    const shotId = await edit()
    assert.equal(await page.locator('[data-tool="rect"]').getAttribute('aria-pressed'), 'true')
    await drag([0.1, 0.1], [0.5, 0.4])
    await photo('editor-box')
    await done()
    const [shot] = await allShots(worker)
    assert.equal(shot.id, shotId)
    assert.equal(shot.edited, true)
    assert.deepEqual({ w: shot.width, h: shot.height, type: shot.type }, { w: 600, h: 400, type: 'image/png' })
    const [edge, inside, outside, original] = await Promise.all([[60, 100], [180, 100], [20, 20]].map(async (pt) => (await pixels(worker, shotId, [pt]))[0]).concat(pixels(worker, shotId, [[60, 100]], 'original').then((r) => r[0])))
    assert.ok(near(edge, RED), `the box's line is red: ${edge}`)
    assert.ok(near(inside, WHITE) && near(outside, WHITE), 'inside and outside stay as they were')
    assert.ok(near(original, WHITE), 'the original is untouched')
    assert.equal(await page.locator(`[data-shot="${shotId}"] [data-edited]`).count(), 1, 'the list says it was edited')
    const img = page.locator(`[data-shot="${shotId}"] [data-shot-image]`)
    assert.ok(await img.evaluate((i) => i.complete && i.naturalWidth > 0), 'the small copy was redrawn')
  })

  await t.test('back to the original: asks, then the file is the untouched picture again and the "edited" mark is gone', async () => {
    const [shot] = await allShots(worker)
    await page.locator(`[data-shot="${shot.id}"] [data-act="edit"]`).click()
    await page.locator('[data-act="reset"]').click()
    await page.getByRole('alertdialog').waitFor()
    await page.locator('[data-confirm]').click()
    await page.locator('[data-gallery]').waitFor()
    const after = (await allShots(worker))[0]
    assert.equal(after.edited, false)
    assert.ok(near((await pixels(worker, shot.id, [[60, 100]]))[0], WHITE))
  })

  await t.test('a highlight tints what is under it and leaves text readable (yellow by default); a box in blue and thick', async () => {
    await clearAll()
    const shotId = await edit()
    await page.locator('[data-tool="highlight"]').click()
    assert.equal(await page.locator('[data-color="#ffd60a"]').getAttribute('aria-checked'), 'true', 'the highlighter starts yellow')
    assert.equal(await page.locator('[data-level]').count(), 0, 'a highlight has no thickness')
    await drag([0.1, 0.6], [0.5, 0.7])
    await page.locator('[data-tool="rect"]').click()
    assert.equal(await page.locator('[data-color="#e5322d"]').getAttribute('aria-checked'), 'true', 'each tool keeps its own colour')
    await page.locator('[data-color="#2563eb"]').click()
    await page.locator('[data-level="3"]').click()
    await drag([0.6, 0.05], [0.95, 0.2])
    await done()
    const [tint, stripe, blueEdge] = await pixels(worker, shotId, [[180, 260], [400, 300], [360, 50]])
    assert.ok(tint[0] > 240 && tint[1] > 200 && tint[1] < 245 && tint[2] < 120, `a yellow tint over white: ${tint}`)
    assert.ok(near(blueEdge, BLUE), `a blue line: ${blueEdge}`)
    assert.ok(stripe, 'the page under is still there')
  })

  await t.test('blur pixelates what is under it (the stripes become one flat grey), arrows and the pen leave their mark', async () => {
    await clearAll()
    const shotId = await edit()
    await page.locator('[data-tool="blur"]').click()
    assert.equal(await page.locator('[data-color]').count(), 0, 'blur has no colour')
    await drag([0.45, 0.6], [0.9, 0.9])
    await page.locator('[data-tool="arrow"]').click()
    await drag([0.1, 0.9], [0.3, 0.7])
    await page.locator('[data-tool="pen"]').click()
    await drag([0.55, 0.05], [0.95, 0.12])
    await photo('editor-marks')
    await done()
    const [a, b] = await pixels(worker, shotId, [[320, 300], [321, 300]])
    assert.ok(Math.abs(a[0] - b[0]) <= 2 && a[0] > 60 && a[0] < 200, `flat grey, not stripes: ${a} ${b}`)
    const arrow = await pixels(worker, shotId, [[96, 336], [120, 320], [144, 304]])
    assert.ok(arrow.some((p) => near(p, RED, 60)), `the arrow\'s line is red somewhere along it: ${arrow.join(' | ')}`)
    const pen = await pixels(worker, shotId, Array.from({ length: 24 }, (_, i) => [335 + i * 10, 20 + Math.round(i * 1.3)]))
    assert.ok(pen.some((p) => near(p, RED, 60)), 'the pen stroke is there')
  })

  await t.test('text: click, type, Enter; it is drawn in the picture; an empty text draws nothing', async () => {
    await clearAll()
    const shotId = await edit()
    await page.locator('[data-tool="text"]').click()
    await page.locator('[data-level="3"]').click()
    const p = await at(0.1, 0.8)
    await page.mouse.click(p.x, p.y)
    await page.locator('[data-text-input]').waitFor()
    await page.keyboard.type('Hoppy')
    await page.keyboard.press('Enter')
    await page.locator('[data-text-input]').waitFor({ state: 'detached' })
    const q = await at(0.6, 0.92)
    await page.mouse.click(q.x, q.y)
    await page.locator('[data-text-input]').waitFor()
    await page.keyboard.press('Enter') // empty
    await done()
    const band = await pixels(worker, shotId, Array.from({ length: 40 }, (_, i) => [60 + i * 4, 330 + (i % 5) * 8]))
    assert.ok(band.some((px) => px[0] > 200 && px[1] < 90 && px[2] < 90), 'red letters in the picture')
    const none = await pixels(worker, shotId, Array.from({ length: 20 }, (_, i) => [360 + i * 4, 372 + (i % 4) * 5]))
    assert.ok(none.every((px) => near(px, WHITE)), 'the empty text left nothing')
  })

  await t.test('undo and redo (buttons and Ctrl+Z) take marks off and put them back; a new mark ends the redo', async () => {
    await clearAll()
    const shotId = await edit()
    assert.equal(await page.locator('[data-act="undo"]').isDisabled(), true)
    await drag([0.1, 0.1], [0.3, 0.3])
    await drag([0.55, 0.05], [0.9, 0.2])
    await page.locator('[data-act="undo"]').click()
    assert.equal(await page.locator('[data-act="redo"]').isDisabled(), false)
    await page.locator('[data-act="redo"]').click()
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('[data-act="undo"]').isDisabled(), true)
    await drag([0.55, 0.05], [0.9, 0.2])
    assert.equal(await page.locator('[data-act="redo"]').isDisabled(), true)
    await done()
    const [first, second] = await pixels(worker, shotId, [[60, 100], [330, 50]])
    assert.ok(near(first, WHITE), 'the first box was undone for good')
    assert.ok(near(second, RED), 'the box drawn after the undo is there')
  })

  await t.test('the editor\'s icon buttons and colour swatches have tooltips too', async () => {
    await edit()
    await tip('[data-tool="rect"]', 'Box')
    await tip('[data-color="#e5322d"]', 'Red')
    await page.locator('[data-act="cancel"]').click()
    await page.locator('[data-gallery]').waitFor()
  })

  await t.test('a screenshot deleted while it is being edited is not brought back by Done: the person is told', async () => {
    await clearAll()
    const shotId = await edit()
    await drag([0.1, 0.1], [0.5, 0.4])
    await worker.evaluate((id) => new Promise((resolve) => { const o = indexedDB.open('hoppy', 1); o.onsuccess = () => { const tx = o.result.transaction('shots', 'readwrite'); tx.objectStore('shots').delete(id); tx.oncomplete = resolve } }), shotId)
    await page.locator('[data-act="done"]').click()
    await toast('Could not save').waitFor()
    await sleep(300)
    assert.equal((await allShots(worker)).length, 0, 'the deleted screenshot stays deleted')
    await page.locator('[data-act="cancel"]').click()
    await page.locator('[data-confirm]').click()
    await page.locator('[data-gallery]').waitFor()
  })

  await t.test('Done with nothing drawn changes nothing; Cancel with nothing drawn closes at once; Cancel with marks asks, and "Keep editing" keeps them', async () => {
    await clearAll()
    const shotId = await edit()
    await page.locator('[data-act="done"]').click()
    await page.locator('[data-gallery]').waitFor()
    assert.equal((await allShots(worker))[0].edited, false)
    await page.locator(`[data-shot="${shotId}"] [data-act="edit"]`).click()
    await page.locator('[data-act="cancel"]').click()
    await page.locator('[data-gallery]').waitFor()
    await page.locator(`[data-shot="${shotId}"] [data-act="edit"]`).click()
    await drag([0.1, 0.1], [0.5, 0.4])
    await page.locator('[data-act="cancel"]').click()
    await page.getByRole('alertdialog').waitFor()
    await page.getByRole('button', { name: 'Keep editing' }).click()
    assert.equal(await page.locator('[data-act="undo"]').isDisabled(), false, 'the marks are still there')
    await page.locator('[data-act="cancel"]').click()
    await page.locator('[data-confirm]').click()
    await page.locator('[data-gallery]').waitFor()
    assert.equal((await allShots(worker))[0].edited, false, 'nothing was saved')
  })

  await t.test('the settings: language and theme apply at once and are saved; the shortcut is shown; "delete all" asks first', async () => {
    await page.locator('[data-open-settings]').click()
    await page.locator('[data-settings]').waitFor()
    await photo('settings-en')
    await page.locator('[data-ui-language]').click()
    await page.getByRole('option', { name: '日本語' }).click()
    await until(() => worker.evaluate(async () => (await chrome.storage.local.get('settings')).settings), (s) => s?.language === 'ja', 'the language saved')
    assert.match(await page.locator('header').innerText(), /設定/)
    await photo('settings-ja')
    await page.locator('[data-ui-language]').click()
    await page.getByRole('option', { name: '简体中文' }).click()
    await page.getByText('设置').first().waitFor()
    await photo('settings-zh')
    await page.locator('[data-ui-language]').click()
    await page.getByRole('option', { name: 'Tiếng Việt' }).click()
    await page.getByText('Cài đặt').first().waitFor()
    await photo('settings-vi')
    await page.locator('[data-ui-theme]').click()
    await page.getByRole('option', { name: 'Tối' }).click()
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'))
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hoppy.display')).theme), 'dark')
    await photo('settings-dark-vi')
    await page.locator('[data-ui-language]').click()
    await page.getByRole('option', { name: 'English' }).click()
    await page.locator('[data-ui-theme]').click()
    await page.getByRole('option', { name: 'Light' }).click()
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false)
    assert.match(await page.locator('[data-settings]').innerText(), /Capture-area shortcut: .*(Alt\+Shift\+S|⌥⇧S)/)
    await page.locator('[data-back]').click()
    await seed(page, { w: 100, h: 80, kind: 'solid' })
    await page.locator('[data-shot]').first().waitFor()
    const kept = (await allShots(worker)).length // (a picture left on the clipboard while pick-up was off may have come in since)
    await page.locator('[data-open-settings]').click()
    await page.locator('[data-clear-all]').click()
    await page.getByRole('button', { name: 'Cancel' }).click()
    assert.equal((await allShots(worker)).length, kept, 'Cancel keeps them all')
    await page.locator('[data-clear-all]').click()
    await page.locator('[data-confirm]').click()
    await toast('Deleted all').waitFor()
    assert.equal((await allShots(worker)).length, 0)
  })
})
