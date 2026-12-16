// What is kept: the cap (the oldest go), the file name of a dragged or saved screenshot.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { load } = require('./load.cjs')
const { overflow, fileName, MAX_SHOTS } = load('src/lib/shots.ts')

const make = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, createdAt: 1000 + i }))

test('under the cap nothing goes; over it, the oldest do', () => {
  assert.equal(MAX_SHOTS, 30)
  assert.deepEqual(overflow(make(30)), [])
  assert.deepEqual(overflow(make(31)), ['s0'])
  assert.deepEqual(overflow(make(33)).sort(), ['s0', 's1', 's2'])
  assert.deepEqual(overflow([...make(5)].reverse(), 3).sort(), ['s0', 's1'], 'the order they are given in does not matter')
  assert.deepEqual(overflow(make(2), 0).sort(), ['s0', 's1'])
})

test('a file is named from the time it was taken, in local time, and is a PNG', () => {
  const t = new Date(2026, 11, 5, 7, 3, 9).getTime()
  assert.equal(fileName(t), 'Hoppy-2026-12-05-07.03.09.png')
  assert.match(fileName(Date.now()), /^Hoppy-\d{4}-\d{2}-\d{2}-\d{2}\.\d{2}\.\d{2}\.png$/)
  assert.doesNotMatch(fileName(t), /[:/\\ ]/, 'safe on every file system')
})
