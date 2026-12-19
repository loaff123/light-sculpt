// Scoring is a separate process. This can run from the published linear images alone.
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { makeTarget } from '../site/optics.mjs'
import { audit, tv } from './metrics.mjs'
import { comparison } from './comparison.mjs'

function read(name) {
  return JSON.parse(readFileSync('docs/data/' + name + '.json', 'utf8'))
}
const { manifest, changes } = read('manifest')
const history = read('history')
const pixels = 64,
  area = (24 / pixels) ** 2
const ids = ['bloom', 'orbit', 'islands']
const targets = Object.fromEntries(ids.map((id) => [id, makeTarget(id, pixels)]))
const planes = {},
  scores = {}

function score(key, target) {
  const plane = read('linear/' + key)
  const { image, ...meta } = plane
  planes[key] = image
  scores[key] = { ...meta, ...audit(plane, target) }
  return scores[key]
}
for (const key of Object.keys(manifest)) {
  const target = targets[key.split('-')[0]] ?? targets.bloom
  const verifier = score(key, target)
  if (history[key]) {
    const primary = key + '-primary'
    score(primary, target)
    verifier.crossTV = tv(planes[primary], planes[key])
  }
}
const drift = (a, b) => tv(planes[a], planes[b])
const low = drift('low-a', 'low-b'),
  high = drift('bloom-smooth', 'high-b')
const baseline = scores['bloom-smooth']
assert.equal(drift('flat-ablation', 'bloom-flat'), 0, 'Flattened glass must give the flat reference')
assert(baseline.error < scores['flat-ablation'].error, 'Shaping Bloom must improve TV')
assert(
  Object.values(changes).every((rms) => rms > 1e-6),
  'Sketch changes must affect geometry',
)
const worstResidual = Math.max(...Object.values(scores).map((s) => Math.abs(s.residual)))
writeFileSync(
  'docs/data/results.json',
  JSON.stringify(
    {
      low,
      high,
      changes,
      worstResidual,
      scores,
    },
    null,
    2,
  ) + '\n',
)

const rows = ids.map((id) => [
  targets[id].map((x) => x / area),
  planes[id + '-flat'],
  planes[id + '-free'],
  planes[id + '-smooth-primary'],
  planes[id + '-smooth'],
  planes[id + '-repeat'],
])
writeFileSync('docs/data/comparison.png', comparison(rows, pixels))

const d = (v) => v.toFixed(4)
const pct = (x) => (100 * x).toFixed(2) + '%'
const pair = (a, b, fmt = d) => fmt(a) + ' / ' + fmt(b)
const report = []
const add = (...lines) => report.push(...lines, '')
const table = (header, data) =>
  add(
    header,
    header
      .split('|')
      .map(() => '---')
      .join('|'),
    ...data.map((row) => row.join(' | ')),
  )

add(
  '# Inverse optics · simulation results',
  '',
  'Each row shows one drawing. From top to bottom they are Bloom, Orbit and Islands.',
  'The six columns show **target**, flat mesh, free mesh, smooth spline, smooth mesh and smooth mesh with a new start and sampling pattern.',
  '',
  '![Three drawings compared with the light from flat, free and constrained surfaces](data/comparison.png)',
  '',
  'All panels use the same exposure. The 8-bit gray code is round(255 I / (I + 0.005)), with I in incident flux/mm².',
  'The target has unit power spread across its pixels. A flat 20 mm square delivers 0.0025 in its interior.',
  'Each of the 64 × 64 cells spans 0.375 mm. Nearest-neighbour enlargement is 3×. The scores use the linear arrays.',
  '',
  '图中三行依次为花朵、轨道和星群。六列依次为目标、平板、无约束网格、平滑样条、平滑网格和重新初始化的平滑网格。所有图使用相同曝光。',
)

add(
  '## Shape and power',
  '',
  'Pairs give **spline / independent mesh**. The spline uses 65,536 rays and tent deposition.',
  'The mesh uses 1,048,576 fresh rays, 256 × 256 cells and direct pixel bins. Both use the same screen.',
  '',
  '- TV is half the summed absolute difference after scaling each image to unit sum. Zero means identical normalized shape.',
  '- ROI is incident power delivered to pixels above 10% of the target peak. Throughput counts hits anywhere on the screen.',
  '- Cross TV compares the two renderers directly. Sampling, facet normals and deposition all affect it.',
  '- Slope is the largest facet gradient norm. Minimum thickness is the smallest vertex height above the entrance plane.',
  '',
  '每组数值先列样条渲染，再列独立网格验证。TV 越小越好。目标区域效率和总透过率均以入射功率为分母。',
)

const runs = ids.flatMap((id) => ['flat', 'free', 'smooth', 'repeat'].map((m) => id + '-' + m))
table(
  'Run | TV | ROI | Throughput | Cross TV | Max slope | Min mm | Solve ms',
  runs.map((key) => {
    const a = scores[key + '-primary'],
      b = scores[key]
    return [
      key,
      pair(a.error, b.error),
      pair(a.roi, b.roi, pct),
      pair(a.throughput, b.throughput, pct),
      d(b.crossTV),
      d(b.maxSlope),
      d(b.minThickness),
      Math.round(history[key].ms),
    ]
  }),
)

const free = scores['orbit-free'],
  smooth = scores['orbit-smooth']
add(
  '## Where the design struggles',
  '',
  'Orbit asks a continuous surface to direct light into narrow strokes. Small changes in ray position move power across the stroke boundaries.',
  'The free and smooth mesh TV scores are ' + pair(free.error, smooth.error) + '.',
  'Their peak absolute axial second derivatives are ' +
    pair(free.peakAxialSecondDerivative, smooth.peakAxialSecondDerivative) +
    ' mm⁻¹, estimated by centered differences of sampled heights along x and y.',
  'The smooth run limits bending at the cost of image fidelity. The free run also accepts a different number of steps, so this comparison does not isolate the effect of the penalty.',
  'Repeat changes both the initial coefficients and sampling seed. It tests sensitivity to those changes together.',
)

add(
  '## Changing only the verification scene',
  '',
  'Bloom uses the smooth design, a 100 mm gap measured from z = 4 mm and a normally incident beam.',
  'The following changes share the baseline rays. Drift is TV relative to that baseline.',
  'Ripple adds 0.002 sin(πx) mm to the mesh heights, with x in mm.',
)

const probes = [
  ['Baseline', 'bloom-smooth'],
  ['Gap 90 mm', 'near'],
  ['Gap 110 mm', 'far'],
  ['Incidence +2°', 'tilt'],
  ['64² cells', 'mesh-64'],
  ['512² cells', 'mesh-512'],
  ['Ripple', 'ripple'],
  ['Reset heights to 4 mm', 'flat-ablation'],
]
table(
  'Change | TV | ROI | Throughput | Drift | Max slope | Min mm',
  probes.map(([label, key]) => {
    const b = scores[key]
    return [
      label,
      d(b.error),
      pct(b.roi),
      pct(b.throughput),
      d(drift(key, 'bloom-smooth')),
      d(b.maxSlope),
      d(b.minThickness),
    ]
  }),
)

add(
  'The ripple is a counterexample to judging a design by useful power alone. It delivers ' +
    pct(scores.ripple.roi) +
    ' into the intended region, yet TV reaches ' +
    d(scores.ripple.error) +
    ' because power moves within the petals.',
  '',
  'Setting all vertices to 4 mm recovers the independent flat image exactly for the same rays.',
  'The RMS vertex height changes between optimized sketches are ' +
    Object.entries(changes)
      .map(([key, rms]) => key + ' ' + d(rms) + ' mm')
      .join(', ') +
    '.',
  '',
  'With jitter seeds 1337 and 8543, mesh-to-mesh TV is **' +
    d(low) +
    '** at 256² rays and **' +
    d(high) +
    '** at 1024². These are two paired observations. More trials would be needed for a confidence interval.',
)

add(
  '## Accounting for every ray',
  '',
  'Each ray carries an equal fraction of the incident power. Exactly one outcome is recorded per ray.',
  'A miss leaves the screen, a lost ray escapes through a side, TIR is total internal reflection and invalid marks numerical failure.',
  'The largest absolute discrepancy between the integrated linear image and hit fraction was ' +
    worstResidual.toExponential(2) +
    '.',
  'Timings are single CPU runs in milliseconds. Mesh times exclude process startup and file I/O.',
)

table(
  'Scene | Incident | Hit | Miss | Side loss | TIR | Invalid | Trace ms',
  Object.entries(scores).map(([key, { counts: c, ms }]) => [
    '[' + key + '](data/linear/' + key + '.json)',
    c.incident,
    c.hit,
    c.miss,
    c.lost,
    c.tir,
    c.invalid,
    ms.toFixed(1),
  ]),
)

add(
  '## Reproduction',
  '',
  'Run `npm run solve`, then `npm run bench`. To rescore the archived linear data alone, run `node bench/score.mjs`.',
  'The independent process starts in an empty temporary directory populated with only its script and anonymous scene JSON.',
  'Node file permissions limit reads to those two files and writes to the output file. A later scoring process loads the targets.',
  '',
  'The exported [Bloom mesh](data/bloom.json) is directly readable by `node verify/trace.mjs docs/data/bloom.json replay.json`.',
  'Its heights are absolute z in mm. Vertex (i,j) lies at (20i/256 − 10, 20j/256 − 10, heights[257j+i]).',
  'The x axis points right and y down. Each square uses the top-left to bottom-right diagonal. Wavelength is in nm.',
  '',
  '[Saved losses and ray counts](data/history.json) · [Scene settings](data/manifest.json) · [All scores](data/results.json) · [Linear irradiance](data/linear/)',
)
writeFileSync('docs/results.md', report.join('\n'))
console.log('Bloom mesh', baseline.error, 'ROI', baseline.roi, 'paired TV', low, high)
