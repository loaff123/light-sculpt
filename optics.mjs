// Millimetres throughout. z=0 entrance; air on both sides, n_glass=1.5.
export const flat = (n = 7) => ({ n, h: Array(n * n).fill(4) })
export function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296
}
export function check({ n, h }) {
  if (
    !Number.isInteger(n) ||
    n < 4 ||
    h.length !== n * n ||
    !h.every((z) => Number.isFinite(z) && z > 0 && z < 60)
  )
    throw new RangeError('Invalid spline geometry')
}
const buffer = (n) => new Float64Array(n)
function basis(x, n, w, k) {
  const scale = (n - 3) / 20,
    u = (x + 10) * scale,
    i = Math.max(0, Math.min(n - 4, Math.floor(u)))
  const t = u - i,
    a = 1 - t
  w[k] = (a * a * a) / 6
  w[k + 1] = (4 - 6 * t * t + 3 * t * t * t) / 6
  w[k + 2] = (4 - 6 * a * a + 3 * a * a * a) / 6
  w[k + 3] = (t * t * t) / 6
  w[k + 4] = -0.5 * a * a * scale
  w[k + 5] = (-2 * t + 1.5 * t * t) * scale
  w[k + 6] = (2 * a - 1.5 * a * a) * scale
  w[k + 7] = 0.5 * t * t * scale
  return i
}
function evalPatch({ n, h }, i, w, k, v) {
  let z = 0,
    p = 0,
    q = 0
  for (let b = 0; b < 4; b++, i += n) {
    const r = h[i] * w[k] + h[i + 1] * w[k + 1] + h[i + 2] * w[k + 2] + h[i + 3] * w[k + 3]
    const d = h[i] * w[k + 4] + h[i + 1] * w[k + 5] + h[i + 2] * w[k + 6] + h[i + 3] * w[k + 7]
    z += r * w[k + 8 + b]
    p += d * w[k + 8 + b]
    q += r * w[k + 12 + b]
  }
  v[0] = z
  v[1] = p
  v[2] = q
}
export function sample(surface, x, y) {
  const w = buffer(16),
    v = buffer(3),
    n = surface.n
  evalPatch(surface, basis(x, n, w, 0) + n * basis(y, n, w, 8), w, 0, v)
  return v // absolute height, dz/dx, dz/dy
}
export function mesh(surface, cells) {
  check(surface)
  return Array.from(
    { length: (cells + 1) ** 2 },
    (_, i) =>
      sample(
        surface,
        (20 * (i % (cells + 1))) / cells - 10,
        (20 * Math.floor(i / (cells + 1))) / cells - 10,
      )[0],
  )
}

// Vector Snell with internal direction (0,0,1), exit normal (-p,-q,1)/sqrt(1+s).
// Return K such that (dx/dz, dy/dz) = K (p,q), and dK/ds.
export function snell(p, q, out = buffer(2)) {
  const s = p * p + q * q,
    r = Math.sqrt(1 - 1.25 * s)
  if (!(r > 0)) return null
  const f = (1.5 - r) / (1 + s),
    dz = 1.5 - f
  out[0] = f / dz
  out[1] = (1.5 * (0.625 / r - f)) / ((1 + s) * dz * dz)
  return out
}
export function ray(surface, x, y) {
  const [z, p, q] = sample(surface, x, y),
    k = snell(p, q)
  return k ? { x, y, z, u: k[0] * p, v: k[0] * q } : null
}
export function samples(n, side, seed) {
  const rng = random(seed),
    count = side ** 2,
    xy = buffer(2 * count),
    w = buffer(16 * count),
    idx = new Int32Array(count)
  for (let j = 0; j < count; j++) {
    const x = (xy[2 * j] = (20 * ((j % side) + rng())) / side - 10)
    const y = (xy[2 * j + 1] = (20 * (Math.floor(j / side) + rng())) / side - 10)
    idx[j] = basis(x, n, w, j * 16) + n * basis(y, n, w, j * 16 + 8)
  }
  return { xy, w, idx, n }
}
export function exits(surface, rays) {
  check(surface)
  const { xy, w, idx, n } = rays
  if (surface.n !== n) throw new Error('Basis mismatch')
  const data = buffer(idx.length * 5),
    v = buffer(3),
    k = buffer(2)
  let tir = 0,
    invalid = 0
  for (let j = 0; j < idx.length; j++) {
    evalPatch(surface, idx[j], w, j * 16, v)
    const i = 5 * j
    if (!snell(v[1], v[2], k)) {
      if (Number.isFinite(v[1] + v[2])) tir++
      else invalid++
      data[i] = NaN
      continue
    }
    data[i] = v[0]
    data[i + 1] = k[0] * v[1]
    data[i + 2] = k[0] * v[2]
    data[i + 3] = k[0]
    data[i + 4] = k[1]
  }
  return { xy, data, tir, invalid }
}
// Tent filter, summing to one even for hits in the outer half pixel.
export function project({ xy, data, tir, invalid }, pixels, gap, reverse = false) {
  if (!Number.isFinite(gap) || gap < 56) throw new Error('Wall intersects model')
  const size = pixels,
    f = size / 24,
    incident = data.length / 5,
    image = buffer(size * size)
  const weights = reverse ? buffer(3 * incident) : null
  let hit = 0,
    miss = 0
  for (let j = 0; j < incident; j++) {
    const i = j * 5,
      z = data[i]
    if (reverse) weights[j * 3] = -1
    if (Number.isNaN(z)) continue
    const d = gap + 4 - z,
      x = (xy[2 * j] + d * data[i + 1] + 12) * f,
      y = (xy[2 * j + 1] + d * data[i + 2] + 12) * f
    if (!Number.isFinite(x + y)) {
      invalid++
      continue
    }
    if (x < 0 || x >= size || y < 0 || y >= size) {
      miss++
      continue
    }
    hit++
    const ix = Math.max(0, Math.min(size - 2, Math.floor(x - 0.5)))
    const iy = Math.max(0, Math.min(size - 2, Math.floor(y - 0.5)))
    const a = x - 0.5 - ix,
      b = y - 0.5 - iy,
      t = iy * size + ix
    if (reverse) {
      weights[j * 3] = t
      weights[j * 3 + 1] = a
      weights[j * 3 + 2] = b
    }
    const u = Math.max(0, Math.min(1, a)),
      v = Math.max(0, Math.min(1, b))
    image[t] += (1 - u) * (1 - v)
    image[t + 1] += u * (1 - v)
    image[t + size] += (1 - u) * v
    image[t + size + 1] += u * v
  }
  const factor = (f * f) / incident
  for (let i = 0; i < image.length; i++) image[i] *= factor
  return { image, counts: { incident, hit, miss, tir, invalid, lost: 0 }, weights }
}
export function render(surface, side, pixels, gap = 100, seed = 551) {
  return project(exits(surface, samples(surface.n, side, seed)), pixels, gap)
}
export function normalize(a) {
  const sum = a.reduce((a, b) => a + b, 0)
  if (!(sum > 0)) throw new Error('Empty target')
  return Float64Array.from(a, (x) => x / sum)
}
// Original analytic masks. Supersample to preserve thin strokes.
function mask(id, x, y) {
  const r = Math.hypot(x, y),
    theta = Math.atan2(x, -y)
  if (id === 'bloom') {
    const t = theta - (Math.round((theta * 5) / (2 * Math.PI)) * 2 * Math.PI) / 5
    const d = Math.hypot((r * Math.cos(t) - 5.53) / 3.65, (r * Math.sin(t)) / 2.16)
    return Math.max(0, Math.min(1, (1 - d) * 6, (r - 2.38) * 3), Math.min(1, (1.64 - r) * 4))
  }
  if (id === 'orbit') {
    const u = 0.866 * x - 0.5 * y,
      v = 0.5 * x + 0.866 * y
    return +(
      (Math.abs(Math.hypot(u / 9, v / 2.54) - 1) < 0.062 && (v > 0 || r > 5)) ||
      Math.abs(r - 5) < 0.19 ||
      Math.hypot(x - 6, y + 6.7) < 0.66
    )
  }
  if (id === 'islands') {
    for (const [cx, cy, s] of [
      [-3.3, 1.1, 6.7],
      [4.5, -5.2, 3.9],
      [5.5, 4.5, 3.05],
    ]) {
      if (Math.sqrt(Math.abs(x - cx) / s) + Math.sqrt(Math.abs(y - cy) / s) < 1.12) return 1
    }
    return 0
  }
  throw new Error('Unknown target')
}
export function makeTarget(id, pixels) {
  const a = buffer(pixels ** 2)
  for (let i = 0; i < a.length; i++)
    for (let v = 0; v < 4; v++)
      for (let u = 0; u < 4; u++)
        a[i] += mask(
          id,
          (((i % pixels) + (u + 0.5) / 4) / pixels - 0.5) * 24,
          ((Math.floor(i / pixels) + (v + 0.5) / 4) / pixels - 0.5) * 24,
        )
  return normalize(a)
}
