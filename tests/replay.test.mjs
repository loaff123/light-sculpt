import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { samples, project, exits, makeTarget, mesh, render, normalize } from '../site/optics.mjs'
import { solve, bounded } from '../site/solver.mjs'
const read = (name) => JSON.parse(readFileSync(name))
const frames = read('site/runs/bloom.json')
const last = frames.at(-1)
test('published replay ends at the verified mesh and screen', () => {
  const heights = read('docs/data/bloom.json').heights
  const grid = mesh(last, 256)
  assert.equal(heights.length, grid.length)
  assert.ok(heights.every((x, i) => Math.abs(x - grid[i]) < 1e-10))
  const primary = read('docs/data/linear/bloom-smooth-primary.json')
  const screen = render(last, 256, 64, 100, 72631)
  assert.ok(primary.image.every((x, i) => Math.abs(x - screen.image[i]) < 1e-12))
  assert.deepEqual(primary.counts, screen.counts)
})
test('the saved checkpoints satisfy the constraints and come from actual CPU steps', () => {
  for (const id of ['bloom', 'orbit', 'islands']) {
    const history = read('site/runs/' + id + '.json')
    assert.ok(history.every((f) => bounded(f) && f.counts.hit >= 0.985 * f.counts.incident))
    const [origin, ...small] = solve(makeTarget(id, 64), { stages: [[8, 96]] })
    assert.equal(origin.step, 0)
    for (const frame of small) {
      const h = history.find((f) => f.step === frame.step).h
      assert.ok(frame.h.every((x, i) => Math.abs(x - h[i]) < 1e-8))
    }
  }
})
test('moving the wall reprojects the same bundle, including off-wall rays', () => {
  const bundle = exits(last, samples(last.n, 64, 888))
  const footprints = []
  for (const gap of [60, 100, 140]) {
    const { counts, image } = project(bundle, 64, gap)
    const { xy, data } = bundle
    let hit = 0
    for (let j = 0; j < counts.incident; j++) {
      const dz = gap + 4 - data[j * 5]
      const x = xy[j * 2] + data[j * 5 + 1] * dz,
        y = xy[j * 2 + 1] + data[j * 5 + 2] * dz
      if (Math.abs(x) < 12 && Math.abs(y) < 12) hit++
    }
    assert.equal(counts.hit, hit)
    assert.ok(Math.abs(image.reduce((x, y) => x + y, 0) * 0.140625 - hit / 4096) < 1e-10)
    footprints.push(image)
  }
  assert.notDeepEqual(footprints[0], footprints[1])
  assert.notDeepEqual(footprints[1], footprints[2])
})
test('empty sketches fail explicitly and moving a stroke changes fitted heights', () => {
  assert.throws(() => normalize(new Float64Array(1024)), /Empty/)
  const stroke = (x) =>
    normalize(Array.from({ length: 1024 }, (_, i) => +(Math.abs(x - (i % 32)) < 2 && i > 128 && i < 896)))
  const fit = (x) => solve(stroke(x), { fast: true }).at(-1)
  const left = fit(10),
    right = fit(22)
  const a = mesh(left, 20),
    b = mesh(right, 20)
  assert.ok(a.some((v, i) => Math.abs(v - b[i]) > 0.1))
  assert.ok(left.step > 0 && right.step > 0)
})
