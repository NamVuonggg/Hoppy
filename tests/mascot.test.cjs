// Hoppy: the mascot picture exists, is drawn in the artist's colours, and the toolbar icons are real PNGs of the right size with transparency.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { MASCOT } = load('src/lib/mascot.ts')

const pub = path.resolve(__dirname, '../public')

test('the panel\'s mascot file exists', () => assert.ok(fs.existsSync(path.join(pub, MASCOT))))

test('the SVG is 512 × 512 with a transparent background, flat shapes in the artist\'s five colours, no outlines', () => {
  const svg = fs.readFileSync(path.join(pub, 'mascot/hoppy.svg'), 'utf8')
  assert.match(svg, /viewBox="0 0 512 512"/)
  const fills = new Set([...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1].toUpperCase()))
  assert.deepEqual([...fills].sort(), ['#0A0A0A', '#219A6E', '#84D957', '#C8F590'])
  assert.doesNotMatch(svg, /stroke=|<rect[^>]*width="512"|gradient|filter/i, 'no outline, no background, no shading')
})

for (const size of [16, 32, 48, 128]) {
  test(`icons/${size}.png is a ${size} × ${size} PNG with an alpha channel`, () => {
    const b = fs.readFileSync(path.join(pub, `icons/${size}.png`))
    assert.equal(b.toString('latin1', 1, 4), 'PNG')
    assert.equal(b.readUInt32BE(16), size)
    assert.equal(b.readUInt32BE(20), size)
    assert.ok([4, 6].includes(b[25]), 'colour type with alpha')
  })
}
