// Dragging a screenshot out of the panel: what the drag carries, and telling our own drag from a foreign one.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { fillDrag, isForeignImageDrag, OWN_DRAG } = load('src/lib/drag.ts')

function fakeData() {
  const store = {}
  const files = []
  return { store, files, effectAllowed: '', items: { add: (f) => files.push(f) }, setData: (type, value) => { store[type] = value }, get types() { return [...(files.length ? ['Files'] : []), ...Object.keys(store)] } }
}

test('the drag carries the picture as a file, as a download for the desktop, and our private mark; copy only', () => {
  const data = fakeData()
  const file = { name: 'Hoppy-2026-12-05-07.03.09.png', type: 'image/png' }
  fillDrag(data, file, 'blob:chrome-extension://abc/123')
  assert.equal(data.effectAllowed, 'copy')
  assert.deepEqual(data.files, [file])
  assert.equal(data.store.DownloadURL, 'image/png:Hoppy-2026-12-05-07.03.09.png:blob:chrome-extension://abc/123')
  assert.ok(OWN_DRAG in data.store)
})

test('a drop of files from elsewhere is a picture to add; our own drag coming back is not, nor is plain text', () => {
  const own = fakeData()
  fillDrag(own, { name: 'a.png', type: 'image/png' }, 'blob:x')
  assert.equal(isForeignImageDrag(own), false)
  assert.equal(isForeignImageDrag({ types: ['Files'] }), true)
  assert.equal(isForeignImageDrag({ types: ['text/plain'] }), false)
  assert.equal(isForeignImageDrag(null), false)
})
