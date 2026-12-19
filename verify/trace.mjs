/**
 * Standalone triangle-mesh forward renderer. No access to the design code.
 * The CLI takes exactly one scene and writes linear irradiance before scoring.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const schema = new Set([
  'units',
  'wavelength',
  'index',
  'width',
  'screen',
  'z',
  'cells',
  'heights',
  'pixels',
  'side',
  'seed',
  'angle',
])

function prepare(scene) {
  for (const key of Object.keys(scene)) {
    if (!schema.has(key)) throw new TypeError('Unexpected scene key ' + key)
  }
  const { units, index, width, cells, heights, pixels, side, seed, angle = 0 } = scene
  if (units !== 'mm') throw new TypeError('Expected mm geometry')
  for (const key of ['width', 'screen', 'z', 'wavelength', 'index']) {
    if (!(Number.isFinite(scene[key]) && scene[key] > 0)) {
      throw new RangeError('Expected finite positive ' + key)
    }
  }
  for (const size of [cells, side, pixels]) {
    if (!Number.isInteger(size) || size < 1 || !Number.isSafeInteger(size * size)) {
      throw new RangeError('Invalid grid or sampling size')
    }
  }
  if (!Number.isSafeInteger(seed)) throw new RangeError('Expected an integer seed')
  if (index < 1 || !Number.isFinite(angle) || Math.abs(angle) >= 90) {
    throw new RangeError('Invalid glass index or incidence angle')
  }
  if (!Array.isArray(heights) || heights.length !== (cells + 1) ** 2) {
    throw new RangeError('Invalid vertex count')
  }
  let minThickness = Infinity,
    maxThickness = 0,
    maxSlope = 0
  const invPitch = cells / width
  for (const h of heights) {
    if (!Number.isFinite(h) || h <= 0 || h >= scene.z) {
      throw new RangeError('Every vertex must be between the entrance and the screen')
    }
    minThickness = Math.min(minThickness, h)
    maxThickness = Math.max(maxThickness, h)
  }
  const grid = Float64Array.from(heights)
  for (let j = 0; j < cells; ++j) {
    for (let i = j * (cells + 1); i < j * (cells + 1) + cells; ++i) {
      const a = grid[i],
        b = grid[i + 1],
        c = grid[i + cells + 1],
        d = grid[i + cells + 2]
      maxSlope = Math.max(
        maxSlope,
        Math.hypot(b - a, d - b) * invPitch,
        Math.hypot(d - c, c - a) * invPitch,
      )
    }
  }
  if (!Number.isFinite(maxSlope)) throw new RangeError('Non-finite triangle slope')
  // Parallel illumination is uniform at z=0. Refract the incident direction into glass.
  const ix = Math.sin((angle * Math.PI) / 180) / index
  const iz = Math.sqrt(1 - ix * ix)
  return { ...scene, grid, minThickness, maxThickness, maxSlope, invPitch, ix, iz, k: ix / iz }
}

// With incidence in XZ, the in-glass path traverses just one row of triangles.
// Solve z = h(x0 + k*z, y0) on both facets and take the first outward crossing.
function cast(s, x0, y0, ray) {
  const { width, cells, grid, ix, iz, k, invPitch, index, screen } = s
  const xCell = (x0 + width / 2) * invPitch
  const yCell = (y0 + width / 2) * invPitch
  const row = Math.min(cells - 1, Math.floor(yCell))
  const v = yCell - row
  const speed = k * invPitch
  const first = Math.floor(xCell + speed * s.minThickness)
  const last = Math.floor(xCell + speed * s.maxThickness)
  const step = k < 0 ? -1 : 1
  if (first < 0 || first >= cells) return 'lost'
  let height = Infinity,
    gx = 0,
    gy = 0
  for (let col = first; col >= 0 && col < cells; col += step) {
    const p = row * (cells + 1) + col
    const a = grid[p],
      b = grid[p + 1],
      c = grid[p + cells + 1],
      d = grid[p + cells + 2]
    const u0 = xCell - col
    // Local square ABCD split along AD. Triangle ABD has u >= v.
    for (let lower = 0; lower < 2; ++lower) {
      const du = lower ? d - c : b - a
      const dv = lower ? c - a : d - b
      const denominator = 1 - speed * du
      if (denominator <= 0) continue
      const t = (a + du * u0 + dv * v) / denominator
      const u = u0 + speed * t
      const eps = 1e-11
      if (u < -eps || u > 1 + eps || (lower ? u > v + eps : u < v - eps)) continue
      if (t > 0 && t < height) {
        height = t
        gx = du * invPitch
        gy = dv * invPitch
      }
    }
    if (height < Infinity || col === last) break
  }
  if (!Number.isFinite(height)) return last < 0 || last >= cells ? 'lost' : 'invalid'

  ray.x = x0 + k * height
  ray.y = y0
  ray.z = height
  const nz = 1 / Math.sqrt(1 + gx * gx + gy * gy)
  const nx = -gx * nz,
    ny = -gy * nz
  const cosGlass = ix * nx + iz * nz
  const cosAirSquared = 1 - index * index * (1 - cosGlass * cosGlass)
  if (!Number.isFinite(cosAirSquared) || cosGlass <= 0) return 'invalid'
  if (cosAirSquared < 0) return 'tir'

  // Scale the tangent component by n_glass/n_air, then restore the air normal.
  const correction = Math.sqrt(cosAirSquared) - index * cosGlass
  ray.dx = index * ix + correction * nx
  ray.dy = correction * ny
  ray.dz = index * iz + correction * nz
  if (ray.dz <= 0) return 'miss'
  const tScreen = (s.z - height) / ray.dz
  ray.sx = ray.x + tScreen * ray.dx
  ray.sy = ray.y + tScreen * ray.dy
  if (!Number.isFinite(ray.sx) || !Number.isFinite(ray.sy)) return 'invalid'
  if (ray.sx < -screen / 2 || ray.sx >= screen / 2 || ray.sy < -screen / 2 || ray.sy >= screen / 2)
    return 'miss'
  return 'hit'
}

export function probe(scene, x, y) {
  const s = prepare(scene)
  if (![x, y].every((v) => Number.isFinite(v) && v >= -s.width / 2 && v < s.width / 2)) {
    throw new RangeError('Ray outside the source')
  }
  const ray = {}
  ray.status = cast(s, x, y, ray)
  return ray
}

export function trace(scene) {
  const start = performance.now()
  const s = prepare(scene)
  const { pixels, side, screen, width, maxSlope, minThickness, maxThickness } = s
  const histogram = new Float64Array(pixels * pixels)
  const counts = { incident: side * side, hit: 0, miss: 0, tir: 0, invalid: 0, lost: 0 }
  // Mulberry32 with open-interval conversion. Jitter both axes within each stratum.
  let state = s.seed >>> 0
  function jitter() {
    state = (state + 0x6d2b79f5) | 0
    let r = Math.imul(state ^ (state >>> 15), 1 | state)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return (((r ^ (r >>> 14)) >>> 0) + 0.5) / 4294967296
  }
  const ray = {}
  for (let j = 0; j < side; ++j) {
    for (let i = 0; i < side; ++i) {
      const x = width * ((i + jitter()) / side - 0.5)
      const y = width * ((j + jitter()) / side - 0.5)
      const status = cast(s, x, y, ray)
      if (status !== 'hit') {
        counts[status]++
        continue
      }
      counts.hit++
      const col = Math.min(pixels - 1, Math.floor((ray.sx / screen + 0.5) * pixels))
      const row = Math.min(pixels - 1, Math.floor((ray.sy / screen + 0.5) * pixels))
      histogram[row * pixels + col]++
    }
  }
  const area = (screen / pixels) ** 2
  const image = Array.from(histogram, (count) => count / (counts.incident * area))
  return {
    image,
    counts,
    ms: performance.now() - start,
    pixels,
    pixelAreaMm2: area,
    irradianceUnits: 'incident flux / mm^2',
    minThickness,
    maxThickness,
    maxSlope,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , input, output] = process.argv
  if (process.argv.length !== 4) throw new Error('Usage: node trace.mjs input.json output.json')
  const scene = JSON.parse(readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
  writeFileSync(output, JSON.stringify(trace(scene)) + '\n')
}
