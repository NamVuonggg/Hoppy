// Vietnamese is the source; English, Japanese and Chinese must have the same keys and the same {placeholders}, and every key
// the source names must exist. (The panel reads them through vue-i18n, the worker and the picker through lib/tr.ts.)
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { tr } = load('src/lib/tr.ts')

const LOCALES = { vi: load('src/i18n/vi.ts').default, en: load('src/i18n/en.ts').default, ja: load('src/i18n/ja.ts').default, zh: load('src/i18n/zh.ts').default }

/** { a: { b: 'x' } } → { 'a.b': 'x' } */
function flat(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'string' ? [[prefix + k, v]] : flat(v, `${prefix}${k}.`)))
}
const FLAT = Object.fromEntries(Object.entries(LOCALES).map(([l, m]) => [l, Object.fromEntries(flat(m))]))
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

test('all four languages have exactly the same keys and placeholders', () => {
  const keys = Object.keys(FLAT.vi).sort()
  for (const l of ['en', 'ja', 'zh']) {
    assert.deepEqual(Object.keys(FLAT[l]).sort(), keys, l)
    for (const key of keys) assert.deepEqual(holes(FLAT[l][key]), holes(FLAT.vi[key]), `${l} ${key}`)
  }
})

test('no message is empty; no stray braces, and none of vue-i18n\'s special characters (| and a literal @)', () => {
  for (const [l, messages] of Object.entries(FLAT)) {
    for (const [key, text] of Object.entries(messages)) {
      assert.ok(text.trim(), `${l} ${key} is empty`)
      assert.equal(text.replace(/\{\w+\}/g, '').match(/[{}|]/), null, `${l} ${key}: stray { } or |`)
      assert.doesNotMatch(text, /@/, `${l} ${key}: @ is vue-i18n's link syntax`)
    }
  }
})

test('each language is written in its own script (Vietnamese keeps its diacritics, never ASCII-stripped)', () => {
  assert.match(FLAT.vi['gallery.emptyTitle'], /[ảàạâấầơưđ]/i)
  assert.match(FLAT.vi['settings.intro'], /[ảàạâấầơưđ]/i)
  assert.match(FLAT.ja['gallery.emptyTitle'], /[぀-ヿ一-鿿]/)
  assert.match(FLAT.zh['gallery.emptyTitle'], /[一-鿿]/)
})

test('every key the source writes out exists (t(\'a.b\'), tr(lang, \'a.b\'), `err.${…}` codes, tools, colours, sizes, sources)', () => {
  const missing = []
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(vue|ts)$/.test(e.name) && !p.includes(`${path.sep}i18n${path.sep}`)) {
        const text = fs.readFileSync(p, 'utf8')
        for (const m of text.matchAll(/\b(?:t|tr|this\.tr)\((?:\w+, )?'((?:menu|select|err|gallery|shot|editor|settings)\.[\w.]+)'/g)) if (!(m[1] in FLAT.vi)) missing.push(`${p}: ${m[1]}`)
      }
    }
  }
  walk(path.resolve(__dirname, '../src'))
  assert.deepEqual(missing, [])
  const { CAPTURE_ERRORS } = load('src/lib/capture.ts')
  for (const code of CAPTURE_ERRORS) assert.ok(`err.${code}` in FLAT.vi, code)
  for (const tool of load('src/lib/annotate.ts').TOOLS) assert.ok(`editor.tools.${tool}` in FLAT.vi, tool)
  for (const level of [1, 2, 3]) assert.ok(`editor.sizes.${level}` in FLAT.vi, String(level))
  for (const c of ['red', 'yellow', 'green', 'blue', 'black', 'white']) assert.ok(`editor.colors.${c}` in FLAT.vi, c)
  for (const s of load('src/lib/shots.ts').SOURCES) assert.ok(`shot.sources.${s}` in FLAT.vi, s)
  for (const l of ['auto', 'vi', 'en', 'ja', 'zh']) assert.ok(`settings.languages.${l}` in FLAT.vi, l)
  for (const th of ['system', 'light', 'dark']) assert.ok(`settings.themes.${th}` in FLAT.vi, th)
})

test('tr() fills placeholders, falls back to English, then to the key, and leaves an unknown placeholder visible', () => {
  assert.equal(tr('en', 'shot.from', { host: 'example.com' }), 'From example.com')
  assert.match(tr('ja', 'shot.from', { host: 'example.com' }), /example\.com/)
  assert.match(tr('en', 'shot.from'), /\{host\}/)
  assert.equal(tr('zh', 'no.such.key'), 'no.such.key')
  assert.match(tr('vi', 'menu.area'), /chụp/)
})
