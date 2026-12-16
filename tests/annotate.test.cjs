// The marks: geometry of a drag, what counts as a real mark, the arrow's head, text halo colour, blur block size, and undo / redo.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { rectBetween, isTiny, arrowHead, contrastOf, blockSize, Marks, lineWidth, fontSize, displayScale, TOOLS, COLORS, DEFAULT_COLOR } = load('src/lib/annotate.ts')

const pic = { width: 1000, height: 600 }

test('a rectangle is the same whichever way it is dragged, and stays inside the picture', () => {
  const want = { x: 100, y: 50, w: 200, h: 100 }
  assert.deepEqual(rectBetween({ x: 100, y: 50 }, { x: 300, y: 150 }, pic), want)
  assert.deepEqual(rectBetween({ x: 300, y: 150 }, { x: 100, y: 50 }, pic), want)
  assert.deepEqual(rectBetween({ x: 300, y: 50 }, { x: 100, y: 150 }, pic), want)
  assert.deepEqual(rectBetween({ x: 900, y: 500 }, { x: 1200, y: 800 }, pic), { x: 900, y: 500, w: 100, h: 100 }, 'dragged past the edge: cut at the edge')
  assert.deepEqual(rectBetween({ x: -50, y: -50 }, { x: 10, y: 10 }, pic), { x: 0, y: 0, w: 10, h: 10 })
})

test('a click or a twitch draws nothing; an empty text is no mark', () => {
  const c = '#e5322d'
  assert.equal(isTiny({ kind: 'rect', color: c, size: 4, x: 0, y: 0, w: 2, h: 80 }, 4), true)
  assert.equal(isTiny({ kind: 'rect', color: c, size: 4, x: 0, y: 0, w: 40, h: 80 }, 4), false)
  assert.equal(isTiny({ kind: 'blur', x: 0, y: 0, w: 40, h: 3 }, 4), true)
  assert.equal(isTiny({ kind: 'arrow', color: c, size: 4, from: { x: 0, y: 0 }, to: { x: 1, y: 1 } }, 4), true)
  assert.equal(isTiny({ kind: 'arrow', color: c, size: 4, from: { x: 0, y: 0 }, to: { x: 30, y: 40 } }, 4), false)
  assert.equal(isTiny({ kind: 'pen', color: c, size: 4, points: [{ x: 1, y: 1 }] }, 4), true)
  assert.equal(isTiny({ kind: 'pen', color: c, size: 4, points: [{ x: 1, y: 1 }, { x: 9, y: 9 }] }, 4), false)
  assert.equal(isTiny({ kind: 'text', color: c, size: 20, at: { x: 0, y: 0 }, text: '   ' }, 0), true)
  assert.equal(isTiny({ kind: 'text', color: c, size: 20, at: { x: 0, y: 0 }, text: 'hi' }, 0), false)
})

test('the arrow head has two barbs behind the tip, equally far from the line, at least 12 px long', () => {
  const [a, b] = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 2)
  assert.ok(a.x < 100 && b.x < 100, 'behind the tip')
  assert.ok(Math.abs(a.y + b.y) < 1e-9, 'mirror images across the line')
  assert.ok(Math.hypot(100 - a.x, a.y) >= 12 - 1e-9)
  const [c, d] = arrowHead({ x: 0, y: 0 }, { x: 0, y: 100 }, 8) // pointing down, thick
  assert.ok(c.y < 100 && d.y < 100)
  assert.ok(Math.hypot(c.x, 100 - c.y) > 30, 'a thick line gets a bigger head')
})

test('text gets a halo that reads against its colour', () => {
  assert.equal(contrastOf('#ffffff'), '#000000')
  assert.equal(contrastOf('#ffd60a'), '#000000')
  assert.equal(contrastOf('#e5322d'), '#ffffff')
  assert.equal(contrastOf('#111111'), '#ffffff')
})

test('the blur blocks are coarse enough to hide text, and grow with the picture', () => {
  assert.equal(blockSize(500), 10)
  assert.equal(blockSize(1000), 10)
  assert.equal(blockSize(3000), 30)
})

test('sizes are drawn on screen and scaled to the picture\'s pixels', () => {
  assert.equal(displayScale(1600, 400), 4)
  assert.equal(displayScale(1600, 0), 1)
  assert.equal(lineWidth(2, 4), 16)
  assert.ok(fontSize(1, 1) < fontSize(2, 1) && fontSize(2, 1) < fontSize(3, 1))
  assert.ok(lineWidth(1, 1) < lineWidth(2, 1) && lineWidth(2, 1) < lineWidth(3, 1))
})

test('the box is red and the highlight yellow from the start; every tool has a colour from the palette', () => {
  assert.equal(DEFAULT_COLOR.rect, '#e5322d')
  assert.equal(DEFAULT_COLOR.highlight, '#ffd60a')
  for (const tool of TOOLS) assert.ok(COLORS.includes(DEFAULT_COLOR[tool]), tool)
  assert.deepEqual([...TOOLS], ['rect', 'highlight', 'arrow', 'pen', 'text', 'blur'])
})

test('undo and redo walk the marks back and forth; a new mark ends the redo', () => {
  const m = new Marks()
  const s = (n) => ({ kind: 'blur', x: n, y: 0, w: 10, h: 10 })
  assert.equal(m.canUndo, false)
  m.add(s(1)); m.add(s(2)); m.add(s(3))
  m.undo(); m.undo()
  assert.deepEqual(m.shapes.map((x) => x.x), [1])
  assert.equal(m.canRedo, true)
  m.redo()
  assert.deepEqual(m.shapes.map((x) => x.x), [1, 2])
  m.add(s(9))
  assert.equal(m.canRedo, false, 'drawing something new drops the undone marks')
  m.undo(); m.undo(); m.undo(); m.undo()
  assert.deepEqual(m.shapes, [])
  assert.equal(m.canUndo, false)
})
