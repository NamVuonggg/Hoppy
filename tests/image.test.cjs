// The size guard on pictures somebody else made (pasted, dropped, on the clipboard): a tiny file can announce billions of pixels.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { pngSize, withinLimits, MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } = load('src/lib/image.ts')

function png(width, height) {
  const b = new Uint8Array(24)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  new DataView(b.buffer).setUint32(16, width)
  new DataView(b.buffer).setUint32(20, height)
  return b
}

test('a PNG header says its size without decoding; anything else is not one', () => {
  assert.deepEqual(pngSize(png(1920, 1080)), { width: 1920, height: 1080 })
  assert.deepEqual(pngSize(png(0xffffffff, 7)), { width: 4294967295, height: 7 })
  assert.equal(pngSize(new Uint8Array(24)), null)
  assert.equal(pngSize(png(1, 1).slice(0, 20)), null, 'too short')
  assert.equal(pngSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')), null)
})

test('a picture is fine up to 50 MB and 100 megapixels: any real screen, an 8K capture included', () => {
  assert.equal(MAX_IMAGE_BYTES, 50 * 1024 * 1024)
  assert.equal(MAX_IMAGE_PIXELS, 100_000_000)
  assert.equal(withinLimits(5_000_000, 3840, 2160), true)
  assert.equal(withinLimits(20_000_000, 7680, 4320), true)
  assert.equal(withinLimits(MAX_IMAGE_BYTES + 1, 100, 100), false, 'too heavy')
  assert.equal(withinLimits(1000, 20000, 20000), false, 'a small file that claims 400 megapixels')
  assert.equal(withinLimits(1000, 0, 100), false)
  assert.equal(withinLimits(1000, 10000, 10000), true, 'exactly the cap')
})
