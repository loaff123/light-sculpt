import { flat, random, samples, exits, project } from './optics.mjs'
const buf = (n) => new Float64Array(n)
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const axpy = (x, a, y) => {
  for (let i = 0; i < x.length; i++) x[i] += a * y[i]
}

// Exact dyadic knot insertion (also used as a multigrid prolongation).
function transfer(a, n, transpose = false) {
  const m = 2 * n - 3,
    b = buf(transpose ? n * n : m * m)
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const k = j * m + i
      const x = i >> 1,
        y = j >> 1
      for (let t = 0; t <= 1 + (j % 2); t++) {
        const v = j % 2 ? (t === 1 ? 0.75 : 0.125) : 0.5
        for (let r = 0; r <= 1 + (i % 2); r++) {
          const w = v * (i % 2 ? (r === 1 ? 0.75 : 0.125) : 0.5)
          const l = (y + t) * n + x + r
          if (transpose) b[l] += w * a[k]
          else b[k] += w * a[l]
        }
      }
    }
  }
  return b
}
export const refine = ({ n, h }) => ({ n: 2 * n - 3, h: transfer(h, n) })
function condition(g, n) {
  const b = g.slice()
  if (n > 6) {
    const m = (n + 3) / 2
    axpy(b, 1.45, transfer(condition(transfer(g, m, true), m), m))
  }
  return b
}
// Conservative coefficient bounds using the convex hull property of B-splines.
export function bounded({ n, h }) {
  const d = 20 / (n - 3),
    s = 0.35 * d,
    c = 0.18 * d * d
  for (let k = 0; k < h.length; k++) {
    const i = k % n,
      z = h[k]
    if (
      z < 2 ||
      z > 8 ||
      (i && Math.abs(z - h[k - 1]) > s) ||
      (k >= n && Math.abs(z - h[k - n]) > s) ||
      (i >= 2 && Math.abs(z - 2 * h[k - 1] + h[k - 2]) > c) ||
      (k >= 2 * n && Math.abs(z - 2 * h[k - n] + h[k - 2 * n]) > c) ||
      (i && k >= n && Math.abs(z - h[k - 1] - h[k - n] + h[k - n - 1]) > c)
    )
      return false
  }
  return true
}
// Separable binomial pyramid. Transpose scatters the loss gradient to finer pixels.
function halve(src, n, transpose = false) {
  const m = n / 2,
    tmp = buf(n * m),
    dst = buf(transpose ? n * n : m * m)
  for (let pass = 0; pass < 2; pass++) {
    const vertical = transpose ? pass === 0 : pass === 1
    const length = vertical ? m : n
    for (let j = 0; j < length; j++)
      for (let i = 0; i < m; i++)
        for (let t = 0; t < 4; t++) {
          const w = t === 0 || t === 3 ? 0.25 : 0.75
          const k = Math.min(n - 1, Math.max(0, 2 * i + t - 1))
          const a = vertical ? k * m + j : j * n + k,
            b = vertical ? i * m + j : j * m + i
          if (!transpose) {
            if (vertical) dst[b] += w * tmp[a]
            else tmp[b] += w * src[a]
          } else {
            if (vertical) tmp[a] += w * src[b]
            else dst[a] += w * tmp[b]
          }
        }
  }
  return dst
}
function objective(image, target, n, weight = 1) {
  const grad = buf(n * n)
  let loss = 0
  for (let i = 0; i < image.length; i++) {
    const a = Math.sqrt(image[i] + 0.045 / image.length),
      b = Math.sqrt(target[i] + 0.045 / image.length)
    loss += weight * (a - b) ** 2
    grad[i] = (weight * (a - b)) / a
  }
  if (n > 4) {
    const sub = objective(halve(image, n), halve(target, n), n / 2, weight * 0.85)
    axpy(grad, 1, halve(sub.grad, n, true))
    loss += sub.loss
  }
  return { loss, grad }
}
// Reverse-mode differentiation through tents, displacement, Snell and spline.
export function evaluate(surface, rays, target, constrained = true) {
  const { n, h } = surface,
    size = Math.sqrt(target.length),
    f = size / 24
  const bundle = exits(surface, rays)
  const { image, counts, weights } = project(bundle, size, 100, true)
  const { data } = bundle,
    { idx, w } = rays
  const { loss, grad: g } = objective(
    image.map((x) => x / (f * f)),
    target,
    size,
  )
  const grad = buf(n * n)
  for (let j = 0; j < idx.length; j++) {
    const t = weights[3 * j]
    if (t < 0) continue
    const a = weights[3 * j + 1],
      b = weights[3 * j + 2],
      u = Math.min(1, Math.max(0, a)),
      v = Math.min(1, Math.max(0, b))
    const gx =
      a === u ? (f / idx.length) * ((1 - v) * (g[t + 1] - g[t]) + v * (g[t + size + 1] - g[t + size])) : 0
    const gy =
      b === v ? (f / idx.length) * ((1 - u) * (g[t + size] - g[t]) + u * (g[t + size + 1] - g[t + 1])) : 0
    const i = j * 5,
      z = data[i],
      du = data[i + 1],
      dv = data[i + 2],
      k = data[i + 3]
    const gz = -(gx * du + gy * dv),
      r = (-2 * gz * data[i + 4]) / (k * k)
    const gp = (104 - z) * (k * gx + r * du),
      gq = (104 - z) * (k * gy + r * dv)
    const l = j * 16
    for (let y = 0; y < 4; y++) {
      const dz = gz * w[l + 8 + y] + gq * w[l + 12 + y],
        dx = gp * w[l + 8 + y]
      for (let x = 0; x < 4; x++) grad[idx[j] + n * y + x] += dz * w[l + x] + dx * w[l + 4 + x]
    }
  }
  // Soft curvature cost in addition to the feasibility checks in the line search.
  let penalty = 0
  if (constrained) {
    const factor = (6 * ((n - 3) / 20) ** 4) / h.length
    for (const d of [1, n])
      for (let i = d; i < h.length - d; i++) {
        if (d === 1 && (i % n === 0 || i % n === n - 1)) continue
        const q = h[i - d] - 2 * h[i] + h[i + d]
        penalty += factor * q * q
        grad[i - d] += 2 * factor * q
        grad[i] -= 4 * factor * q
        grad[i + d] += 2 * factor * q
      }
  }
  return { loss: loss + penalty, grad, counts }
}

// L-BFGS with additive multi-grid initial inverse, backtracking and hard constraints.
function direction(grad, n, memory) {
  const q = grad.slice(),
    alpha = []
  for (const { s, y, rho } of memory) {
    const a = dot(q, s) * rho
    alpha.push(a)
    axpy(q, -a, y)
  }
  const result = condition(q, n)
  if (memory.length) {
    const { y, rho } = memory[0],
      scale = 1 / (rho * dot(y, condition(y, n)))
    for (let i = 0; i < q.length; i++) result[i] *= scale
  }
  for (let j = memory.length - 1; j >= 0; j--) {
    const { s, y, rho } = memory[j]
    axpy(result, alpha[j] - rho * dot(result, y), s)
  }
  return result
}
export function solve(
  target,
  {
    seed = 42,
    perturb = false,
    constrained = true,
    fast = false,
    stages = fast
      ? [
          [12, 50],
          [15, 76],
          [18, 100],
        ]
      : [
          [24, 96],
          [32, 128],
          [44, 160],
          [60, 192],
        ],
    onFrame = () => {},
  } = {},
) {
  const start = performance.now(),
    rng = random(seed)
  let surface = flat(),
    step = 0,
    state
  if (perturb) surface.h = surface.h.map((x) => x + 0.01 * (rng() - 0.5))
  const frames = []
  for (let stage = 0; stage < stages.length; stage++) {
    if (stage) surface = refine(surface)
    const [iterations, side] = stages[stage],
      n = surface.n
    const rays = samples(n, side, seed + stage * 773)
    const memory = []
    state = evaluate(surface, rays, target, constrained)
    function save() {
      const snap = {
        step,
        n,
        side,
        ms: Math.round(performance.now() - start),
        loss: state.loss,
        counts: state.counts,
        h: Array.from(surface.h),
      }
      frames.push(snap)
      onFrame(snap)
    }
    if (!stage) save()
    for (let iter = 0; iter < iterations; iter++) {
      const p = direction(state.grad, n, memory),
        descent = dot(p, state.grad)
      let scale = memory.length ? 1 : 0.35 / Math.max(...p.map(Math.abs)),
        accepted = false
      for (let attempt = 0; attempt < 20; attempt++, scale *= 0.5) {
        const h = Float64Array.from(surface.h, (x, i) => x - scale * p[i])
        const next = { n, h }
        if (constrained ? !bounded(next) : h.some((v) => v <= 0 || v >= 60)) continue
        const trial = evaluate(next, rays, target, constrained)
        if (constrained && trial.counts.hit < 0.985 * side * side) continue
        if (trial.loss > state.loss - 0.0001 * scale * descent) continue
        const s = p.map((x) => -scale * x),
          y = trial.grad.map((x, i) => x - state.grad[i]),
          curvature = dot(y, s)
        if (curvature > 1e-13) memory.unshift({ s, y, rho: 1 / curvature })
        if (memory.length > 10) memory.pop()
        surface = next
        state = trial
        step++
        accepted = true
        if (fast || step <= 8 || step % 4 === 0 || iter === iterations - 1) save()
        break
      }
      if (!accepted) {
        if (!memory.length) break
        memory.length = 0
      }
    }
    if (frames.at(-1).step !== step || frames.at(-1).n !== n) save()
  }
  return frames
}
