import { sample, ray, random } from './optics.mjs'

// Fixed display curve, independent of the requested drawing or current maximum.
export function expose(canvas, image) {
  const g = canvas.getContext('2d'),
    px = g.createImageData(64, 64)
  image.forEach((I, i) => {
    const x = I / (I + 0.005)
    px.data[4 * i] = 14 + 375 * Math.pow(x, 0.86)
    px.data[4 * i + 1] = 18 + 307 * x
    px.data[4 * i + 2] = 24 + 310 * x * x
    px.data[4 * i + 3] = 255
  })
  g.putImageData(px, 0, 0)
}
const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]
export function scene(canvas, screen, { surface, view, gap, t, probe, focus }) {
  const g = canvas.getContext('2d')
  const W = canvas.clientWidth,
    H = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, W, H)
  const small = W < 620,
    cx = W * 0.311,
    cy = H * 0.485
  const R = Math.min(H * (small ? 0.285 : 0.336), W * 0.164)
  const wallX = W * (0.78 + 0.00068 * (gap - 100))
  const size = small ? 11 : 13
  function path(points, stroke, width = 1, fill) {
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    if (fill) {
      g.closePath()
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.lineWidth = width
      g.strokeStyle = stroke
      g.stroke()
    }
  }
  function label(text, x, y, color = '#c6cfda', align = 'center') {
    g.textAlign = align
    g.fillStyle = color
    g.font = '500 ' + size + 'px "Segoe UI",Arial,sans-serif'
    g.fillText(text, x, y)
  }
  function halo(x, y, w, h, color) {
    g.save()
    g.translate(x, y)
    g.scale(w, h)
    const gradient = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, 'transparent')
    g.fillStyle = gradient
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
  function grad(x, y, X, Y, ...colors) {
    const a = g.createLinearGradient(x, y, X, Y)
    colors.forEach((c, i) => a.addColorStop(i / (colors.length - 1), c))
    return a
  }
  // The bench is a schematic with enlarged transverse axes and surface relief.
  const top = small ? 21 : 24
  const wall = (x, y) => [wallX + x * R * 0.954, cy + R * (y - x * 0.072)]
  const plate = (x, y, z = 4) => [
    cx + x * R * 0.464 + (z - 4) * R * 0.064,
    cy + R * (y * 0.795 - x * 0.194),
  ]
  const cyGlass = (x, y) => sample(surface, x * 10, y * 10)[0]
  function face(x, y) {
    return plate(x, y, 4 + (cyGlass(x, y) - 4) * 2.8)
  }
  g.fillStyle = '#afccee22'
  const spacing = small ? 18 : 25
  for (let j = cy % spacing; j < H; j += spacing)
    for (let i = (W / 2) % spacing; i < W; i += spacing) g.fillRect(i, j, 1.15, 1.15)
  const rays = []
  function add(x, y, highlight = false) {
    const r = ray(surface, x * 10, y * 10)
    if (!r) return
    const d = gap + 4 - r.z,
      tx = (r.x + d * r.u) / 12,
      ty = (r.y + d * r.v) / 12
    rays.push({ x, y, tx, ty, highlight })
  }
  const rng = random(806)
  for (let row = 0; row < 13; row++)
    for (let col = 0; col < 6; col++)
      add(((col + 0.05 + 0.9 * rng()) * 2) / 6 - 1, ((row + 0.48) * 2) / 13 - 1)
  if (probe)
    for (let i = 0; i < 24; i++) add(focus[0] + 0.22 * (rng() - 0.5), focus[1] + 0.22 * (rng() - 0.5), true)
  function drawGlass() {
    const back = corners.map(([x, y]) => plate(x, y, 0))
    const front = []
    for (let i = 0; i < 4; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 4]
      for (let j = 0; j < 32; j++)
        front.push(face(a[0] + ((b[0] - a[0]) * j) / 32, a[1] + ((b[1] - a[1]) * j) / 32))
    }
    path(back, '#a7e4ff', 1.3, '#479ddd42')
    for (const i of [0, 3]) {
      const a = i * 32,
        b = a + 32
      path(
        [back[i], back[(i + 1) % 4], front[b % 128], ...front.slice(a, b).reverse()],
        '#c0ecff',
        1,
        grad(cx, cy - R, cx, cy + R, '#bbecffb0', '#4285bdc4', '#244e7f9c', '#94d9ffd9'),
      )
    }
    path(
      front,
      '#b8f1ff',
      1.7,
      grad(
        cx - R * 0.4,
        cy - R,
        cx + R * 0.5,
        cy + R,
        '#b8edffbc',
        '#3677a69e',
        '#83dfff54',
        '#2566979c',
        '#8ad9fda0',
      ),
    )
    // Follow isoparametric lines on the live surface.
    for (let k = 1; k < 17; k++)
      for (let axis = 0; axis < 2; axis++) {
        const pts = []
        for (let j = 0; j <= 36; j++) {
          const a = k / 8.5 - 1,
            b = j / 18 - 1
          pts.push(axis ? face(a, b) : face(b, a))
        }
        path(pts, k % 4 === 0 ? '#d0f5ff68' : '#d0f5ff39', 0.75)
      }
    path([...front, front[0]], '#d3f5ff', 1.2)
    g.save()
    g.clip()
    path(
      [
        [cx - R, cy + R * 0.6],
        [cx + R, cy - R * 2],
        [cx + R, cy - R * 1.56],
        [cx - R, cy + R],
      ],
      null,
      0,
      '#eaffff20',
    )
    g.restore()
    for (const [x, y] of [front[0], front[32], back[3], front[64]]) halo(x, y, 12, 12, '#b0eeffaa')
  }
  function renderRays() {
    label(t(small ? 'beamShort' : 'beam'), W * 0.105, top, '#f7cf90')
    label(t('glass'), cx - 0.06 * R, top, '#b6daff')
    halo(cx, cy, R * 1.4, R * 1.5, '#4dacf948')
    halo(cx * 0.48, cy, cx, R * 1.35, '#ffb45428')
    const incoming = grad(0, 0, cx, 0, '#ffab4211', '#ffba5380', '#ffe2a7d0')
    for (const { x, y, highlight } of rays) {
      if (highlight) continue
      const a = plate(x, y, 0)
      path([[0, a[1]], a], incoming, small ? 0.66 : 1.02)
      path([[0, a[1]], a], '#ffb0470d', small ? 2 : 5)
    }
    drawGlass()
    const outgoing = grad(cx, 0, wallX, 0, '#fff6d5a0', '#ffcc66ac', '#ffad3074', '#ffcf7bb1')
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (const { x, y, tx, ty, highlight } of rays) {
      const p = face(x, y),
        q = wall(tx, ty)
      const start = plate(x, y, 0)
      g.globalCompositeOperation = highlight ? 'source-over' : 'lighter'
      g.globalAlpha = highlight ? 0.69 : probe ? 0.13 : small ? 0.51 : 0.86
      if (highlight) path([[0, start[1]], start, p], '#66e1ff', 1.05)
      else path([start, p], '#ffebba64', 0.58)
      path([p, q], highlight ? '#65edff' : outgoing, highlight ? 1.1 : small ? 0.75 : 1)
      if (!probe && y > -0.92) {
        g.globalAlpha = small ? 0.046 : 0.085
        path([p, q], '#ffc056', small ? 2 : 4)
      }
    }
    g.restore()
    if (probe) {
      const [x, y] = face(...focus)
      g.beginPath()
      g.arc(x, y, small ? 7 : 12, 0, 2 * Math.PI)
      g.strokeStyle = '#0d3144'
      g.lineWidth = 4
      g.stroke()
      g.strokeStyle = '#fff'
      g.lineWidth = 1.8
      g.stroke()
    }
  }
  function section() {
    const mid = cx,
      half = R * 0.84
    const edge = (y) => [mid + (cyGlass(0, y) - 4) * R * 0.3, cy + y * half]
    const a = mid - R * 0.28
    path(
      [[a, cy - half], ...Array.from({ length: 81 }, (_, i) => edge(i / 40 - 1)), [a, cy + half]],
      '#b4eaff',
      1.4,
      '#5ac1ff60',
    )
    const end = wallX - 1.16 * R
    path(
      [
        [end, cy - R],
        [end, cy + R],
      ],
      '#adbed0',
      2,
    )
    for (let j = 0; j < 21; j++) {
      const y = (j - 10) / 10,
        r = ray(surface, 0, y * 10)
      if (!r) continue
      const dy = (r.y + r.v * (gap + 4 - r.z)) / 12
      path([[0, cy + y * half], edge(y), [end, cy + R * dy]], '#ffcc77ad', 1)
    }
    label(t('cut'), mid, top, '#b6daff')
  }
  function meshView() {
    const center = W * 0.307,
      scale = Math.min(W * 0.143, R * 1.18)
    const point = (x, y, z) => [
      center + scale * (x - y) * 0.89,
      cy + scale * ((x + y) * 0.385 - (z - 4) * 0.54),
    ]
    const rows = Array.from({ length: 37 }, (_, j) =>
      Array.from({ length: 37 }, (_, i) => {
        const x = i / 18 - 1,
          y = j / 18 - 1
        return point(x, y, cyGlass(x, y))
      }),
    )
    for (let j = 1; j <= 36; j++)
      for (let i = 1; i <= 36; i++) {
        const a = rows[j - 1][i - 1],
          b = rows[j - 1][i],
          c = rows[j][i],
          d = rows[j][i - 1]
        const shade = Math.max(23, Math.min(78, 46 + (400 * (b[1] - d[1])) / scale))
        path([a, b, c, d, a], '#a9ebff8f', 0.56, 'hsl(205 58% ' + shade + '%)')
      }
    label(t('relief'), center, top, '#b6daff')
  }
  if (view === 'rays') renderRays()
  if (view === 'section') section()
  if (view === 'mesh') meshView()
  label(t(small ? 'compact' : 'computed'), wallX, top)
  g.save()
  g.translate(wallX, cy)
  g.transform(0.954, -0.072, 0, 1, 0, 0)
  g.shadowColor = '#ffb75033'
  g.shadowBlur = 30
  g.fillStyle = '#101821'
  g.fillRect(-R - 4, -R - 4, 2 * R + 8, 2 * R + 8)
  g.shadowBlur = 0
  g.strokeStyle = '#647184'
  g.lineWidth = 1
  g.strokeRect(-R - 4, -R - 4, 2 * R + 8, 2 * R + 8)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(screen, -R, -R, 2 * R, 2 * R)
  for (const [x, y] of corners) {
    const A = x * (R + 4),
      B = y * (R + 4)
    path(
      [
        [A - 10 * x, B],
        [A, B],
        [A, B - 10 * y],
      ],
      '#c2cbd8',
      1.4,
    )
  }
  if (probe)
    for (const { tx, ty, highlight } of rays)
      if (highlight && Math.max(Math.abs(tx), Math.abs(ty)) <= 1) {
        g.beginPath()
        g.arc(R * tx, R * ty, 1.6, 0, Math.PI * 2)
        g.fillStyle = '#00dfff'
        g.fill()
        g.strokeStyle = '#004658'
        g.lineWidth = 0.8
        g.stroke()
      }
  g.restore()
  if (!small)
    label(view === 'rays' ? t(probe ? 'move' : 'illustration') : t('schematic'), W * 0.5, H - 23, '#97a7bc')
  return (x, y) => {
    const u = (x - cx) / (0.464 * R),
      v = ((y - cy) / R + u * 0.194) / 0.795
    return [u, v].map((a) => Math.max(-0.88, Math.min(0.88, a)))
  }
}
