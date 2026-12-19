import test from 'node:test'
import assert from 'node:assert/strict'
import {
  flat,
  check,
  sample,
  snell,
  ray,
  render,
  samples,
  exits,
  project,
  makeTarget,
} from '../site/optics.mjs'
import { refine, evaluate, bounded, solve } from '../site/solver.mjs'
function close(a, b, eps = 1e-10) {
  assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
}
function plane(p, q = 0, n = 11) {
  return {
    n,
    h: flat(n).h.map((z, i) => z + ((((i % n) - 1) * p + (Math.floor(i / n) - 1) * q) * 20) / (n - 3)),
  }
}
test('normal incidence preserves directions and uniform footprint', () => {
  const r = ray(flat(), 3, -2)
  close(r.z, 4)
  close(r.u, 0)
  close(r.v, 0)
  const { image, counts } = render(flat(), 256, 48)
  assert.equal(counts.hit, 65536)
  close(image.reduce((a, b) => a + b) / 4, 1)
  close(image[0], 0)
  close(image[24 * 48 + 24], 1 / 400, 0.00015)
})
test('tilt agrees with scalar Snell angles and absolute intersection', () => {
  for (const p of [0.1, -0.08]) {
    const r = ray(plane(p), 0, 0)
    const theta = Math.asin(1.5 * Math.sin(Math.atan(p))) - Math.atan(p)
    close(r.u, Math.tan(theta))
    close(r.v, 0)
    close(r.z, 4 + 10 * p)
    const bundle = exits(plane(p), samples(11, 1, 77))
    const { image } = project(bundle, 64, 110)
    const x = image.reduce((a, b, i) => a + b * ((((i % 64) + 0.5) * 24) / 64 - 12), 0) * (24 / 64) ** 2
    close(x, bundle.xy[0] + (114 - bundle.data[0]) * Math.tan(theta))
  }
})
test('refinement preserves the continuous surface and normal', () => {
  const s = flat()
  s.h = s.h.map((x, i) => x + 0.2 * Math.sin(i))
  for (const x of [-10, -4.2, 0, 2.22, 10])
    for (const y of [-10, 1.23, 10]) sample(s, x, y).forEach((z, i) => close(z, sample(refine(s), x, y)[i]))
})
test('invalid geometry, steep plane, misses and nonfinite intersections', () => {
  assert.throws(() => check({ n: 4, h: Array(16).fill(NaN) }))
  assert.throws(() => check({ n: 4, h: [4] }))
  assert.throws(() => check(plane(-1)))
  assert.equal(snell(0.9, 0), null)
  assert.equal(render(plane(1), 32, 16).counts.tir, 1024)
  assert.equal(render(plane(0.52), 32, 16).counts.miss, 1024)
  assert.equal(bounded(plane(0.5)), false)
  const bundle = exits(flat(), samples(7, 1, 99))
  bundle.data[1] = NaN
  assert.equal(project(bundle, 16, 100).counts.invalid, 1)
})
test('reverse spline, refraction, multiscale tent and curvature gradients vs central differences', () => {
  const s = plane(0.021, -0.013, 7),
    rays = samples(7, 13, 101),
    target = makeTarget('bloom', 16)
  s.h[25] += 0.008
  const { grad } = evaluate(s, rays, target)
  const eps = 1e-6
  let worst = 0
  for (let i = 0; i < 49; i++) {
    const z = s.h[i]
    s.h[i] = z + eps
    const plus = evaluate(s, rays, target).loss
    s.h[i] = z - eps
    const minus = evaluate(s, rays, target).loss
    s.h[i] = z
    worst = Math.max(worst, Math.abs(grad[i] - (plus - minus) / (2 * eps)))
  }
  console.log('max absolute derivative error', worst)
  assert.ok(worst < 1e-7)
})
test('small CPU run changes the geometry, respects bounds and concentrates flux', () => {
  const target = makeTarget('bloom', 32)
  const frames = solve(target, { fast: true })
  assert.ok(frames.length > 10)
  for (const s of frames) {
    assert.ok(bounded(s))
    assert.ok(s.counts.hit >= 0.985 * s.counts.incident)
  }
  assert.ok(frames.at(-1).loss < frames[0].loss * 0.2)
  const region = (s) => render(s, 128, 32).image.reduce((a, b, i) => a + (target[i] > 0 ? b : 0), 0)
  assert.ok(region(frames.at(-1)) > 2 * region(frames[0]))
})
