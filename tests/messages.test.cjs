// Who may tell the worker what: the panel's capture request and the picker's answer are checked before anything is done.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { parsePanel, parsePicker, parseNotice, fromOwnPage, fromOwnScript } = load('src/lib/messages.ts')

test('the panel may ask for an area or a visible-page capture, nothing else', () => {
  assert.deepEqual(parsePanel({ type: 'hoppy:capture', mode: 'area' }), { type: 'hoppy:capture', mode: 'area' })
  assert.deepEqual(parsePanel({ type: 'hoppy:capture', mode: 'visible' }), { type: 'hoppy:capture', mode: 'visible' })
  for (const bad of [null, 5, 'x', [], {}, { type: 'hoppy:capture' }, { type: 'hoppy:capture', mode: 'full' }, { type: 'other', mode: 'area' }]) assert.equal(parsePanel(bad), null)
})

test('the picker says what was picked (numbers only) or that it was cancelled', () => {
  const area = { x: 1, y: 2, w: 30, h: 40 }
  assert.deepEqual(parsePicker({ type: 'hoppy:region', area, viewport: { w: 800, h: 600 } }), { type: 'hoppy:region', area, viewport: { w: 800, h: 600 } })
  assert.deepEqual(parsePicker({ type: 'hoppy:cancel' }), { type: 'hoppy:cancel' })
  assert.deepEqual(parsePicker({ type: 'hoppy:region', area: { ...area, evil: 1 }, viewport: { w: 8, h: 6 } }).area, area, 'extra fields are dropped')
  for (const bad of [null, {}, { type: 'hoppy:region' }, { type: 'hoppy:region', area: { x: 'a', y: 0, w: 1, h: 1 }, viewport: { w: 1, h: 1 } }, { type: 'hoppy:region', area, viewport: { w: Infinity, h: 1 } }, { type: 'hoppy:region', area: 5, viewport: {} }]) {
    assert.equal(parsePicker(bad), null)
  }
})

test('a notice is a known failure with a time', () => {
  assert.deepEqual(parseNotice({ code: 'restricted', at: 5 }), { code: 'restricted', at: 5 })
  for (const bad of [null, {}, { code: 'nope', at: 5 }, { code: 'failed' }, { code: 'failed', at: 'x' }]) assert.equal(parseNotice(bad), null)
})

test('only this extension\'s own page may ask from the panel, and only this extension\'s script (in a tab) may answer for the picker', () => {
  const origin = 'chrome-extension://abc/'
  assert.equal(fromOwnPage({ id: 'abc', url: 'chrome-extension://abc/sidepanel.html' }, 'abc', origin), true)
  assert.equal(fromOwnPage({ id: 'abc', url: 'https://evil.example/' }, 'abc', origin), false, 'a page of the web')
  assert.equal(fromOwnPage({ id: 'other', url: 'chrome-extension://abc/sidepanel.html' }, 'abc', origin), false, 'another extension')
  assert.equal(fromOwnPage({ id: 'abc' }, 'abc', origin), false)
  assert.equal(fromOwnScript({ id: 'abc', tab: { id: 3 } }, 'abc'), true)
  assert.equal(fromOwnScript({ id: 'abc' }, 'abc'), false, 'not from a tab')
  assert.equal(fromOwnScript({ id: 'other', tab: { id: 3 } }, 'abc'), false)
})
