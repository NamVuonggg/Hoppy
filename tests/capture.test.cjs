// Taking a screenshot: which pages can be captured, and where the picked area sits in the picture Chrome returns.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { isCapturable, cropBox, hostOf, isPermissionError, isRestrictedError, errorCode } = load('src/lib/capture.ts')

test('web pages can be captured; Chrome\'s own pages, the stores and extension pages cannot', () => {
  for (const url of ['https://example.com/a?b=1', 'http://localhost:3000/', 'file:///Users/me/a.html']) assert.equal(isCapturable(url), true, url)
  for (const url of ['chrome://extensions', 'chrome-extension://abc/sidepanel.html', 'about:blank', 'view-source:https://example.com', 'devtools://devtools/bundled/inspector.html', 'https://chromewebstore.google.com/detail/x', 'https://chrome.google.com/webstore/detail/x', 'https://microsoftedge.microsoft.com/addons/detail/x', '', undefined, 'not a url']) {
    assert.equal(isCapturable(url), false, String(url))
  }
  assert.equal(isCapturable('https://chrome.google.com/other'), true, 'only the store part of that host')
})

test('the host is what is shown next to a screenshot', () => {
  assert.equal(hostOf('https://www.example.com:8080/a?b#c'), 'www.example.com:8080')
  assert.equal(hostOf('file:///Users/me/a.html'), undefined)
  assert.equal(hostOf(undefined), undefined)
  assert.equal(hostOf('garbage'), undefined)
})

test('the picked area is scaled from CSS pixels to the picture\'s pixels, on each axis on its own', () => {
  // a 1000×600 viewport captured on a 2x screen
  assert.deepEqual(cropBox({ x: 100, y: 50, w: 200, h: 100 }, { w: 1000, h: 600 }, { width: 2000, height: 1200 }), { x: 200, y: 100, w: 400, h: 200 })
  // browser zoom 125% on a 1x screen: the viewport is 800 CSS px wide for 1000 device px
  assert.deepEqual(cropBox({ x: 80, y: 40, w: 160, h: 80 }, { w: 800, h: 480 }, { width: 1000, height: 600 }), { x: 100, y: 50, w: 200, h: 100 })
  // not an exact multiple: rounded, never fractional
  const box = cropBox({ x: 10.3, y: 10.3, w: 33.3, h: 33.3 }, { w: 1000, h: 600 }, { width: 1500, height: 900 })
  for (const v of Object.values(box)) assert.ok(Number.isInteger(v))
})

test('an area that spills over the picture is cut at its edge; nothing left (or nonsense) is null', () => {
  assert.deepEqual(cropBox({ x: 900, y: 500, w: 300, h: 300 }, { w: 1000, h: 600 }, { width: 1000, height: 600 }), { x: 900, y: 500, w: 100, h: 100 })
  assert.deepEqual(cropBox({ x: -20, y: -20, w: 60, h: 60 }, { w: 1000, h: 600 }, { width: 1000, height: 600 }), { x: 0, y: 0, w: 40, h: 40 })
  assert.equal(cropBox({ x: 1000, y: 0, w: 50, h: 50 }, { w: 1000, h: 600 }, { width: 1000, height: 600 }), null)
  assert.equal(cropBox({ x: 0, y: 0, w: NaN, h: 5 }, { w: 1000, h: 600 }, { width: 1000, height: 600 }), null)
  assert.equal(cropBox({ x: 0, y: 0, w: 5, h: 5 }, { w: 0, h: 600 }, { width: 1000, height: 600 }), null)
})

test('Chrome\'s refusal for a page the extension has no right to is told apart from a broken capture', () => {
  assert.equal(isPermissionError('Cannot access contents of the page. Extension manifest must request permission to access the respective host.'), true)
  assert.equal(isPermissionError("Either the '<all_urls>' or 'activeTab' permission is required."), true)
  assert.equal(isPermissionError('Failed to capture tab: unknown error'), false)
})

test('an error is named by what Chrome says: its own pages are "restricted", a missing right is "permission", the rest "failed"', () => {
  assert.equal(errorCode('Cannot access a chrome:// URL'), 'restricted')
  assert.equal(errorCode('The extensions gallery cannot be scripted.'), 'restricted')
  assert.equal(errorCode('Cannot access contents of url "chrome-extension://abc/x.html". Extension manifest must request permission to access this host.'), 'restricted')
  assert.equal(errorCode('Cannot access contents of the page. Extension manifest must request permission to access the respective host.'), 'permission')
  assert.equal(errorCode('Failed to capture tab: unknown error'), 'failed')
  assert.equal(isRestrictedError('Cannot access contents of the page.'), false)
})
