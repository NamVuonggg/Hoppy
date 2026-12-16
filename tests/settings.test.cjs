// Settings: what is read from storage is untrusted, so one function turns anything into a valid shape.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { normalize, uiLanguage, browserUiLanguage, DEFAULT_SETTINGS } = load('src/lib/settings.ts')

test('nothing, or garbage, is the defaults: the browser\'s language, clipboard pick-up on', () => {
  for (const raw of [undefined, null, 5, 'x', [], {}, { language: 'fr', clipboard: 'yes' }]) assert.deepEqual(normalize(raw), DEFAULT_SETTINGS)
  assert.deepEqual(DEFAULT_SETTINGS, { language: 'auto', clipboard: true })
})

test('valid values are kept', () => {
  assert.deepEqual(normalize({ language: 'ja', clipboard: false }), { language: 'ja', clipboard: false })
})

test('the panel speaks the chosen language, else the browser\'s (vi, ja, zh) and English otherwise', () => {
  assert.equal(uiLanguage(normalize({ language: 'en' }), 'vi-VN'), 'en')
  assert.equal(uiLanguage(normalize({}), 'vi-VN'), 'vi')
  assert.equal(uiLanguage(normalize({}), 'fr-FR'), 'en')
  assert.equal(uiLanguage(normalize({}), 'ja-JP'), 'ja')
  assert.equal(uiLanguage(normalize({}), 'zh_TW'), 'zh')
  assert.equal(browserUiLanguage('VI-vn'), 'vi')
  assert.equal(browserUiLanguage(''), 'en')
})
