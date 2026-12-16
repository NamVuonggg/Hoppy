// Taking a screenshot in a real Chromium: the area picker on a real page (drag, cancel), the capture of the visible page, the cut-out
// picture really being what was picked, pages that cannot be captured saying so, and the panel showing what arrived.
// Needs a build, Playwright and a full Chromium:
//   PLAYWRIGHT_MODULE=… PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=… node --test tests/capture.browser.test.cjs   (after npm run build)
// HOPPY_SCREENSHOTS=<folder> saves pictures to look at.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { skipReason, launch, until, allShots, pixels, shots: shotsDir, sleep } = require('./helpers/browser.cjs')

const PAGE = `<!doctype html><meta charset="utf-8"><title>Shots</title>
<body style="margin:0;background:#cfe8ff">
  <div style="position:absolute;left:100px;top:100px;width:200px;height:100px;background:#2e7d32"></div>
  <div style="position:absolute;left:500px;top:300px;width:120px;height:80px;background:#ff6f00"></div>
  <p style="position:absolute;left:100px;top:400px;font:20px sans-serif">The page being captured</p>`

const near = (got, want, tol = 3) => got.slice(0, 3).every((v, i) => Math.abs(v - want[i]) <= tol)
const GREEN = [0x2e, 0x7d, 0x32]
const ORANGE = [0xff, 0x6f, 0x00]

test('capturing: the area picker, the visible page, pages that cannot be captured, and the panel showing the result', {
  skip: skipReason, timeout: 240000,
}, async (t) => {
  const { context, worker, id, close } = await launch({ hosts: true })
  t.after(close)
  await context.route('https://shots.test/**', (route) => route.fulfill({ contentType: 'text/html', body: PAGE }))

  // Chrome opens the side panel only inside a click or a key press, which cannot be sent from here: the call is recorded instead
  await worker.evaluate(() => { globalThis.__opened = []; chrome.sidePanel.open = async (o) => { globalThis.__opened.push(o) } })
  const opened = () => worker.evaluate(() => globalThis.__opened)
  const notice = () => worker.evaluate(async () => (await chrome.storage.session.get('hoppy.notice'))['hoppy.notice'])
  const photo = async (page, name) => { if (shotsDir) { fs.mkdirSync(shotsDir, { recursive: true }); await page.screenshot({ path: path.join(shotsDir, `${name}.png`) }) } }

  const page = await context.newPage()
  await page.setViewportSize({ width: 1000, height: 700 })
  await page.goto('https://shots.test/')
  await page.bringToFront()
  const tabId = () => worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://shots.test/*' }))[0].id)
  // Chrome allows two captures a second: a person never hits that, a test must wait
  const start = async (mode) => { await sleep(700); const tab = await tabId(); await worker.evaluate(({ mode, tab }) => globalThis.hoppyStart(mode, tab), { mode, tab }) }
  const pickerUp = () => page.evaluate(() => [...document.documentElement.children].some((e) => e.style.zIndex === '2147483647'))
  const drag = async (x0, y0, x1, y1) => { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2); await page.mouse.move(x1, y1); await page.mouse.up() }

  await t.test('the shortcut / menu opens the panel for that tab first, then puts the picker on the page', async () => {
    await start('area')
    assert.deepEqual(await opened(), [{ tabId: await tabId() }])
    await until(pickerUp, Boolean, 'the picker on the page')
    await photo(page, 'picker')
    // the picker is a closed shadow root: the page's own scripts cannot see inside it
    assert.equal(await page.evaluate(() => [...document.documentElement.children].find((e) => e.style.zIndex === '2147483647').shadowRoot), null)
  })

  await t.test('a page cannot drive the picker: synthetic Esc / mouse events dispatched by the page\'s own script are ignored', async () => {
    await page.evaluate(() => {
      const host = [...document.documentElement.children].find((e) => e.style.zIndex === '2147483647')
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) host.dispatchEvent(new PointerEvent(type, { clientX: 100, clientY: 100, bubbles: true, composed: true }))
    })
    await sleep(500)
    assert.equal(await pickerUp(), true, 'still waiting for the person')
    assert.equal((await allShots(worker)).length, 0)
  })

  await t.test('Esc takes the picker away and keeps nothing', async () => {
    await page.keyboard.press('Escape')
    await until(pickerUp, (up) => !up, 'the picker gone')
    assert.equal((await allShots(worker)).length, 0)
  })

  await t.test('a click or a twitch picks nothing: the picker stays; dragging an area keeps exactly that area, without the picker in it', async () => {
    await start('area')
    await until(pickerUp, Boolean)
    await page.mouse.click(300, 300)
    await page.mouse.move(300, 300); await page.mouse.down(); await page.mouse.move(303, 302); await page.mouse.up()
    assert.equal(await pickerUp(), true, 'too small to be an area')
    await drag(100, 100, 300, 200) // exactly the green block
    await until(pickerUp, (up) => !up)
    const [shot] = await until(() => allShots(worker), (l) => l.length === 1, 'one screenshot kept')
    assert.deepEqual({ w: shot.width, h: shot.height, source: shot.source, host: shot.host, type: shot.type, thumb: shot.thumbType }, { w: 200, h: 100, source: 'area', host: 'shots.test', type: 'image/png', thumb: 'image/webp' })
    const px = await pixels(worker, shot.id, [[2, 2], [100, 50], [197, 97], [0, 0], [199, 99]])
    for (const p of px) assert.ok(near(p, GREEN), `green all over the picked area, got ${p}`) // no dim layer, no frame of the picker
  })

  await t.test('dragging up and to the left works the same, and the picture is what is on the page there', async () => {
    await start('area')
    await until(pickerUp, Boolean)
    await drag(620, 380, 500, 300) // the orange block, from its bottom-right corner
    const [shot] = await until(() => allShots(worker), (l) => l.length === 2)
    assert.deepEqual({ w: shot.width, h: shot.height }, { w: 120, h: 80 })
    for (const p of await pixels(worker, shot.id, [[5, 5], [60, 40], [115, 75]])) assert.ok(near(p, ORANGE), String(p))
  })

  await t.test('the visible page is captured as it is, at the size of the window', async () => {
    await start('visible')
    const [shot] = await until(() => allShots(worker), (l) => l.length === 3)
    assert.deepEqual({ w: shot.width, h: shot.height, source: shot.source }, { w: 1000, h: 700, source: 'visible' })
    const [green, orange, sky] = await pixels(worker, shot.id, [[200, 150], [560, 340], [900, 600]])
    assert.ok(near(green, GREEN) && near(orange, ORANGE) && near(sky, [0xcf, 0xe8, 0xff]), `${green} ${orange} ${sky}`)
    assert.equal((await opened()).length, 4, 'the panel was asked to open each time (3 areas, 1 page)')
  })

  await t.test('a page nobody may capture is said, not ignored, whichever way it was started: a "restricted" notice for the panel, nothing kept', async () => {
    const chromePage = await context.newPage()
    await chromePage.goto('chrome://version')
    await chromePage.bringToFront()
    const tab = await worker.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id)
    for (const mode of ['area', 'visible']) {
      await worker.evaluate(() => chrome.storage.session.clear())
      await sleep(700)
      await worker.evaluate(({ mode, tab }) => globalThis.hoppyStart(mode, tab), { mode, tab })
      assert.equal((await notice())?.code, 'restricted', mode)
    }
    assert.equal((await allShots(worker)).length, 3)
    await chromePage.close()
  })

  await t.test('the panel lists what was captured, newest first, and a capture made while it is open appears at once', async () => {
    const panel = await context.newPage()
    await panel.setViewportSize({ width: 400, height: 900 })
    await panel.goto(`chrome-extension://${id}/sidepanel.html`)
    await panel.locator('[data-shot-list]').waitFor()
    assert.equal(await panel.locator('[data-shot]').count(), 3)
    assert.match(await panel.locator('[data-shot]').first().innerText(), /1000 × 700/)
    assert.match(await panel.locator('[data-shot]').nth(2).innerText(), /200 × 100/)
    assert.match(await panel.locator('[data-shot]').nth(2).innerText(), /shots\.test/)
    for (const img of await panel.locator('[data-shot-image]').all()) assert.ok(await img.evaluate((i) => i.complete && i.naturalWidth > 0), 'the small copy really loads')
    await photo(panel, 'panel-after-capture')

    await page.bringToFront()
    await start('visible')
    await panel.locator('[data-shot]').nth(3).waitFor()
    assert.equal(await panel.locator('[data-shot]').count(), 4)
    await panel.close()
  })

  await t.test('an old screenshot is dropped when the 31st arrives', async () => {
    const before = await allShots(worker)
    await worker.evaluate(async () => {
      const db = await new Promise((resolve) => { const o = indexedDB.open('hoppy', 1); o.onsuccess = () => resolve(o.result) })
      const base = (await new Promise((resolve) => { const q = db.transaction('shots').objectStore('shots').getAll(); q.onsuccess = () => resolve(q.result) }))[0]
      await new Promise((resolve) => {
        const tx = db.transaction('shots', 'readwrite')
        for (let i = 0; i < 27; i++) tx.objectStore('shots').put({ ...base, id: `old-${i}`, createdAt: 1000 + i })
        tx.oncomplete = resolve
      })
    })
    assert.equal((await allShots(worker)).length, before.length + 27)
    await start('visible')
    await sleep(500)
    const after = await until(() => allShots(worker), (l) => l.length === 30, 'the cap of 30')
    assert.ok(!after.some((s) => s.id === 'old-0'), 'the oldest went')
    assert.ok(after.some((s) => s.id === 'old-26'))
  })
})
