// Run from the project root after `npm run solve`. No target scoring here.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { mesh, render } from '../site/optics.mjs'
import { independent } from './isolated.mjs'

const runs = JSON.parse(readFileSync('work/runs.json', 'utf8'))
const pixels = 64,
  screen = 24,
  cells = 256,
  seed = 1337
const linear = 'docs/data/linear'
mkdirSync(linear, { recursive: true })
const write = (name, value) => writeFileSync('docs/data/' + name + '.json', JSON.stringify(value) + '\n')

const designs = {}
const manifest = {}

// Sampled axial second derivatives of the original grid heights.
// This proxy describes the input shape, not smoothness across triangle edges.
function maxBend({ heights: h, cells, width }) {
  let peak = 0
  const stride = cells + 1
  for (let i = 0; i < h.length; ++i) {
    if (i % stride > 0 && i % stride < cells)
      peak = Math.max(peak, Math.abs(h[i - 1] - 2 * h[i] + h[i + 1]))
    if (i >= stride && i < h.length - stride)
      peak = Math.max(peak, Math.abs(h[i - stride] - 2 * h[i] + h[i + stride]))
  }
  return peak * (cells / width) ** 2
}

function verify(key, heights, overrides = {}) {
  const settings = {
    units: 'mm',
    wavelength: 589.3,
    index: 1.5,
    width: 20,
    screen,
    z: 104,
    cells,
    pixels,
    angle: 0,
    seed,
    side: 1024,
    ...overrides,
  }
  const scene = { ...settings, heights }
  const result = independent(scene)
  if (key === 'bloom-smooth') write('bloom', scene)
  write('linear/' + key, { ...settings, ...result, peakAxialSecondDerivative: maxBend(scene) })
  manifest[key] = settings
}

const history = {}
for (const { id, mode, surface, seed: trainingSeed, ms, steps, loss, history: log } of runs) {
  assert(['bloom', 'orbit', 'islands'].includes(id))
  assert(['flat', 'free', 'smooth', 'repeat'].includes(mode))
  const key = id + '-' + mode
  assert(!manifest[key], 'Duplicate ' + key)
  history[key] = { trainingSeed, steps, loss, ms, history: log }
  const heights = Array.from(mesh(surface, cells))
  if (mode === 'smooth') designs[id] = heights
  verify(key, heights)

  const side = 256,
    primarySeed = 72631
  const start = performance.now()
  const { image, counts } = render(surface, side, pixels, 100, primarySeed)
  write('linear/' + key + '-primary', {
    ms: performance.now() - start,
    side,
    pixels,
    screen,
    seed: primarySeed,
    pixelAreaMm2: (screen / pixels) ** 2,
    irradianceUnits: 'incident flux / mm^2',
    counts,
    image: Array.from(image),
  })
}
assert.equal(Object.keys(manifest).length, 12)
write('history', history)

// Paired changes to just one variable at a time. The two side counts
// each use two jitter patterns. All geometry probes share the baseline seed.
const { bloom } = designs
const { surface } = runs.find((r) => r.id === 'bloom' && r.mode === 'smooth')
verify(
  'flat-ablation',
  bloom.map(() => 4),
)
verify('near', bloom, { z: 94 })
verify('far', bloom, { z: 114 })
verify('tilt', bloom, { angle: 2 })
for (const n of [64, 512]) verify('mesh-' + n, Array.from(mesh(surface, n)), { cells: n })
const ripple = bloom.map((h, i) => h + 0.002 * Math.sin(Math.PI * (((i % (cells + 1)) * 20) / cells - 10)))
verify('ripple', ripple)
verify('low-a', bloom, { side: 256 })
verify('low-b', bloom, { side: 256, seed: 8543 })
verify('high-b', bloom, { seed: 8543 })

// Vertex RMS in mm, comparing the same coordinates across designs.
const changes = {}
for (const [a, b] of [
  ['bloom', 'orbit'],
  ['bloom', 'islands'],
  ['orbit', 'islands'],
]) {
  const d2 = designs[a].reduce((s, v, i) => s + (v - designs[b][i]) ** 2, 0)
  changes[a + '/' + b] = Math.sqrt(d2 / designs[a].length)
}
write('manifest', { changes, manifest })
console.log('Wrote', Object.keys(manifest).length, 'independent and 12 primary linear irradiance planes.')
