import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { audit, tv } from './metrics.mjs'
import { independent } from './isolated.mjs'

const target = [1, 0, 0, 0]
const plane = {
  pixels: 2,
  screen: 4,
  pixelAreaMm2: 4,
  side: 2,
  image: [0.125, 0, 0, 0],
  counts: { incident: 4, hit: 2, miss: 1, lost: 1, invalid: 0, tir: 0 },
}

test('A dim copy can have perfect shape but half the useful power', () => {
  assert.deepEqual(audit(plane, target), { error: 0, roi: 0.5, throughput: 0.5, residual: 0 })
  assert.equal(tv([1, 0], [0, 1]), 1)
  assert.throws(() => tv([0, 0], [1, 1]), /No finite positive/)
})
test('Reject inconsistent power or nonexclusive outcomes', () => {
  assert.throws(() => audit({ ...plane, image: [1, 0, 0, 0] }, target), /integral/)
  assert.throws(() => audit({ ...plane, counts: { ...plane.counts, tir: 1 } }, target), /accounting/)
})
test('An isolated CLI run produces linear power without targets', () => {
  const input = {
    units: 'mm',
    wavelength: 589.3,
    index: 1.5,
    width: 20,
    screen: 24,
    z: 104,
    cells: 1,
    heights: [4, 4, 4, 4],
    pixels: 2,
    angle: 0,
    seed: 1,
    side: 16,
  }
  const output = independent(input)
  const flat = audit({ ...input, ...output }, target)
  assert.equal(flat.throughput, 1)
  assert.equal(flat.roi, 0.25)
})
