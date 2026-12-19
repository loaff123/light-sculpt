import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { probe, trace } from './trace.mjs'

function plate(height = () => 4, cells = 16, width = 20) {
  const heights = []
  for (let j = 0; j <= cells; ++j) {
    for (let i = 0; i <= cells; ++i) {
      heights.push(height(width * (i / cells - 0.5), width * (j / cells - 0.5)))
    }
  }
  return {
    units: 'mm',
    wavelength: 532,
    index: 1.5,
    width,
    screen: 24,
    z: 104,
    cells,
    heights,
    pixels: 24,
    side: 200,
    seed: 1337,
    angle: 0,
  }
}
function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}
function checkFlux(result) {
  const { counts, pixelAreaMm2, image } = result
  const { incident, hit, miss, tir, invalid, lost } = counts
  assert.equal(hit + miss + tir + invalid + lost, incident)
  close(image.reduce((a, b) => a + b, 0) * pixelAreaMm2, hit / incident)
}

test('aligned flat plate illuminates each mm² at exactly 1/400 incident flux', () => {
  const s = plate()
  const r = probe(s, 3, -2)
  assert.deepEqual([r.dx, r.dy, r.dz, r.sx, r.sy], [0, 0, 1, 3, -2])
  const result = trace(s)
  assert.equal(result.counts.hit, 40000)
  assert.equal(result.maxSlope, 0)
  assert.equal(result.minThickness, 4)
  result.image.forEach((flux, p) => {
    const x = p % 24,
      y = Math.floor(p / 24)
    assert.equal(flux, x >= 2 && x < 22 && y >= 2 && y < 22 ? 1 / 400 : 0)
  })
  checkFlux(result)
})

test('planes follow the scalar angle law, including oblique multi-cell intersections', () => {
  for (const slope of [-0.17, 0, 0.19]) {
    for (const angle of [-13, 0, 7]) {
      const scene = { ...plate((x) => 4 + x * slope, 128), angle }
      const x = 0.31,
        y = 2.15
      const ray = probe(scene, x, y)
      const glass = Math.asin(Math.sin((angle * Math.PI) / 180) / scene.index)
      const normal = -Math.atan(slope)
      const out = normal + Math.asin(scene.index * Math.sin(glass - normal))
      const z = (4 + slope * x) / (1 - slope * Math.tan(glass))
      close(ray.z, z)
      close(ray.dx, Math.sin(out))
      close(ray.dz, Math.cos(out))
      close(ray.sx, x + z * Math.tan(glass) + (scene.z - z) * Math.tan(out))
      close(ray.sy, y)
      const result = trace(scene)
      close(result.maxSlope, Math.abs(slope))
      assert.equal(result.counts.invalid, 0)
      checkFlux(result)
    }
  }
})

test('both faces of a nonplanar square use the exported AD diagonal', () => {
  const scene = { ...plate(undefined, 1, 2), heights: [4, 4, 4, 4.2] }
  const upper = probe(scene, 0.4, -0.4)
  const lower = probe(scene, -0.4, 0.4)
  close(upper.z, 4.06)
  close(lower.z, 4.06)
  close(upper.dx, 0)
  close(lower.dy, 0)
  assert.ok(upper.dy > 0)
  close(upper.dy, lower.dx)
})

test('TIR, screen misses and side escape are exclusive losses', () => {
  const steep = trace(plate((x) => 4 + x, 4, 2))
  assert.equal(steep.counts.tir, steep.counts.incident)
  checkFlux(steep)
  const narrow = trace({ ...plate(), screen: 10 })
  assert.equal(narrow.counts.miss, 30000)
  checkFlux(narrow)
  for (const angle of [-20, 20]) {
    const result = trace({ ...plate(), angle })
    assert.ok(result.counts.lost > 0)
    assert.ok(result.counts.miss > 0)
    assert.equal(result.counts.invalid, 0)
    checkFlux(result)
  }
})

test('bad geometry, bad material and target-bearing scenes fail before tracing', () => {
  for (const invalid of [0, -1, NaN, Infinity, 104, null]) {
    const s = plate()
    s.heights[17] = invalid
    assert.throws(() => trace(s), /vertex/)
  }
  for (const invalid of [
    { units: 'm' },
    { index: 0.7 },
    { angle: 90 },
    { heights: [1] },
    { side: 0 },
    { pixels: 1.5 },
    { target: [] },
    { cache: {} },
  ])
    assert.throws(() => trace({ ...plate(), ...invalid }))
})

test('isolated CLI needs just the scene and tracer, reproducible across processes', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-trace-'))
  try {
    const scene = { ...plate((x, y) => 4 + 0.004 * (x * x - y * y)), side: 113 }
    copyFileSync(new URL('./trace.mjs', import.meta.url), join(cwd, 'trace.mjs'))
    writeFileSync(join(cwd, 'scene.json'), JSON.stringify(scene))
    assert.deepEqual(readdirSync(cwd).sort(), ['scene.json', 'trace.mjs'])
    execFileSync(process.execPath, ['trace.mjs', 'scene.json', 'linear.json'], { cwd })
    const result = JSON.parse(readFileSync(join(cwd, 'linear.json'), 'utf8'))
    checkFlux(result)
    assert.deepEqual(result.image, trace(scene).image)
    assert.notDeepEqual(result.image, trace({ ...scene, seed: 0 }).image)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})
