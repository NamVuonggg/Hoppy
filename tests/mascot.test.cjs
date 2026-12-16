// Hoppy: the clips last what src/lib/mascot.ts says (the swap between two clips is timed by it, so a wrong length shows as a jump),
// the next clip never repeats the last one, and the toolbar icons are real PNGs of the right size with transparency.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { CLIPS, CLIP_NAMES, STILL, clipUrl, nextClip } = load('src/lib/mascot.ts')

const pub = path.resolve(__dirname, '../public')

/** The chunks of a WebP file: [fourcc, offset of its data, size] */
function chunks(b) {
  assert.equal(b.toString('ascii', 0, 4), 'RIFF')
  assert.equal(b.toString('ascii', 8, 12), 'WEBP')
  const out = []
  for (let at = 12; at + 8 <= b.length; ) {
    const size = b.readUInt32LE(at + 4)
    out.push([b.toString('ascii', at, at + 4), at + 8, size])
    at += 8 + size + (size % 2)
  }
  return out
}

/** Total length of an animated WebP in ms: the sum of the ANMF frame durations */
const webpLength = (b) => chunks(b).filter(([id]) => id === 'ANMF').reduce((sum, [, at]) => sum + b.readUIntLE(at + 12, 3), 0)

for (const name of CLIP_NAMES) {
  test(`${name}.webp is a 160 × 160 animated WebP with transparency that lasts ${CLIPS[name]} ms`, () => {
    const b = fs.readFileSync(path.join(pub, clipUrl(name)))
    const [, at] = chunks(b).find(([id]) => id === 'VP8X')
    assert.ok(b[at] & 0x02, 'animation flag')
    assert.ok(b[at] & 0x10, 'alpha flag')
    assert.equal(b.readUIntLE(at + 4, 3) + 1, 160)
    assert.equal(b.readUIntLE(at + 7, 3) + 1, 160)
    assert.equal(webpLength(b), CLIPS[name])
  })
}

test('a still picture exists for reduced motion', () => assert.ok(fs.existsSync(path.join(pub, STILL))))

test('nextClip never repeats the last clip', () => {
  for (const last of [undefined, ...CLIP_NAMES]) {
    for (let i = 0; i < 50; i++) {
      const next = nextClip(last, () => i / 50)
      assert.notEqual(next, last)
      assert.ok(CLIP_NAMES.includes(next))
    }
  }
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
