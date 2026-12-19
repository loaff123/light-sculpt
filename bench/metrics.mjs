import { strict as assert } from 'node:assert'

function power(samples) {
  assert(
    samples.every((x) => Number.isFinite(x) && x >= 0),
    'Invalid intensity',
  )
  const total = samples.reduce((s, x) => s + x, 0)
  assert(total > 0 && Number.isFinite(total), 'No finite positive power for shape comparison')
  return total
}

// Total variation distance of unit-sum images. It does not see uniform losses.
export function tv(a, b) {
  assert.equal(a.length, b.length)
  const p = power(a),
    q = power(b)
  return a.reduce((s, x, i) => s + Math.abs(x / p - b[i] / q), 0) / 2
}

export function audit(plane, target) {
  const { image, pixels, screen, pixelAreaMm2, counts, side } = plane
  const { incident, hit, miss, lost, invalid, tir } = counts
  assert.equal(image.length, pixels ** 2)
  assert.equal(pixelAreaMm2, (screen / pixels) ** 2)
  assert([incident, hit, miss, lost, invalid, tir].every((n) => Number.isSafeInteger(n) && n >= 0))
  assert.equal(incident, side ** 2)
  assert.equal(hit + miss + lost + invalid + tir, incident, 'Broken ray accounting')
  assert(Math.abs(power(target) - 1) < 1e-6, 'Target requires unit power')
  const throughput = hit / incident
  const residual = power(image) * pixelAreaMm2 - throughput
  assert(Math.abs(residual) < 1e-8, 'Image integral disagrees with hit count')
  const threshold = Math.max(...target) * 0.1
  const roi = image.reduce((s, x, i) => (target[i] > threshold ? s + x * pixelAreaMm2 : s), 0)
  return { error: tv(image, target), roi, throughput, residual }
}
