import { flat, makeTarget, normalize, samples, exits, project, mesh } from './optics.mjs'
import { scene, expose } from './scene.mjs'
import { labels, icon } from './labels.mjs'
const $ = (id) => document.getElementById(id),
  all = (s) => document.querySelectorAll(s)
const target = $('target'),
  ctx = target.getContext('2d', { willReadFrequently: true })
const stage = $('scene'),
  step = $('step'),
  wall = $('wall'),
  play = $('play'),
  shape = $('shape')
const blank = { ...flat(), step: 0 }
let zh = false,
  preset = 'bloom',
  status = 'loading',
  frames = [blank],
  index = 0,
  rotation = 0
let view = 'rays',
  probe = false,
  focus = [0, 0],
  mapFocus,
  worker,
  clock,
  generation = 0
let rays,
  bundle,
  surface,
  region,
  stats,
  cursor = [128, 128]
const cache = new Map()
const t = (key) => labels[key][+zh]
const press = (button, on) => button.setAttribute('aria-pressed', String(on))
const setStatus = (s) => {
  status = s
  document.body.dataset.status = s
}
const percent = (x) => (100 * x).toFixed(2) + '%'
const paintScene = () => {
  if (surface) mapFocus = scene(stage, $('screen'), { surface, view, gap: +wall.value, t, probe, focus })
}
function describe() {
  const solving = status === 'solving',
    playing = status === 'playing'
  const f = frames[index]
  shape.disabled = !region || status === 'loading'
  shape.hidden = solving
  $('cancel').hidden = !solving
  shape.querySelector('span').textContent = t(playing ? 'pause' : 'shape')
  icon(shape.querySelector('i'), playing ? 'pause' : 'spark')
  $('mode').textContent = t(
    status === 'error'
      ? preset
        ? 'missing'
        : 'error'
      : !region
        ? 'empty'
        : solving
          ? 'working'
          : preset
            ? 'cached'
            : 'fast',
  )
  step.disabled = solving || frames.length < 2
  play.disabled = step.disabled
  play.setAttribute('aria-label', t(playing ? 'pause' : 'play'))
  icon(play.firstElementChild, playing ? 'pause' : 'play')
  $('steps').textContent = f.step + ' / ' + (solving ? '…' : frames.at(-1).step)
  step.max = String(Math.max(1, frames.length - 1))
  step.value = String(index)
  step.setAttribute('aria-valuetext', $('steps').textContent)
  $('gap').textContent = wall.value + ' mm'
  for (const input of [step, wall])
    input.style.setProperty('--fill', (100 * (input.value - input.min)) / (input.max - input.min) + '%')
  all('[data-id]').forEach((b) => press(b, b.dataset.id === preset))
  all('[data-view]').forEach((b) => press(b, b.dataset.view === view))
  $('probe').hidden = view !== 'rays'
  press($('probe'), probe)
  stage.style.touchAction = probe ? 'none' : 'pan-y'
  stage.style.cursor = probe ? 'crosshair' : 'default'
  $('rotate').lastElementChild.textContent = rotation * 90 + '°'
  if (!stats) return
  count.textContent = stats.incident.toLocaleString('en-US')
  const { hit, incident, miss, tir, lost, invalid } = stats
  $('flux').textContent = percent(hit / incident)
  $('live').textContent =
    (zh ? '当前光线统计　未命中 ' : 'Current rays · missed ') +
    miss +
    (zh ? '，全反射 ' : ' · TIR ') +
    tir +
    (zh ? '，侧面损失 ' : ' · side loss ') +
    lost +
    (zh ? '，无效 ' : ' · invalid ') +
    invalid +
    (zh ? '。控制网格 ' : ' · grid ') +
    f.n +
    ' × ' +
    f.n
  $('screen').setAttribute('aria-label', t('screen') + ' · ' + $('roi').textContent)
}
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  all('[data-t]').forEach((e) => (e.textContent = t(e.dataset.t)))
  all('[data-a]').forEach((e) => {
    e.setAttribute('aria-label', t(e.dataset.a))
    e.title = t(e.dataset.a)
  })
  describe()
  paintScene()
}
function projectScreen() {
  const { image, counts } = project(bundle, 64, +wall.value)
  stats = counts
  expose($('screen'), image)
  const area = (24 / 64) ** 2
  const power = region ? image.reduce((sum, x, i) => sum + (region[i] ? x * area : 0), 0) : 0
  $('roi').textContent = region ? percent(power) : '—'
  paintScene()
  describe()
}
function show(i) {
  index = i
  const n = frames[i].n
  let h = frames[i].h
  for (let a = 0; a < rotation; a++) h = h.map((_, k) => h[(n - 1 - (k % n)) * n + Math.floor(k / n)])
  surface = { n, h }
  if (rays?.n !== n) rays = samples(n, 256, 72631)
  bundle = exits(surface, rays)
  projectScreen()
}
function stop() {
  clearTimeout(clock)
  generation++
  if (worker) {
    worker.terminate()
    worker = null
  }
  setStatus('ready')
}
function reset() {
  const loading = status === 'loading'
  stop()
  probe = false
  view = 'rays'
  rotation = 0
  wall.value = 100
  if (loading && preset) {
    select(preset)
    return
  }
  show(0)
}
function seal(mask) {
  const threshold = Math.max(...mask) * 0.1
  region = threshold ? mask.map((x) => +(x > threshold)) : null
}
function padImage(id) {
  const intensity = makeTarget(id, 256),
    max = intensity.reduce((a, b) => Math.max(a, b))
  const pixels = ctx.createImageData(256, 256)
  intensity.forEach((x, i) => pixels.data.set([247, 244, 231, (255 * x) / max], 4 * i))
  ctx.putImageData(pixels, 0, 0)
}
async function select(id) {
  stop()
  preset = id
  frames = [blank]
  rotation = 0
  wall.value = 100
  padImage(id)
  seal(makeTarget(id, 64))
  setStatus('loading')
  show(0)
  const token = generation
  try {
    if (!cache.has(id)) {
      const response = await fetch('./runs/' + id + '.json')
      if (!response.ok) throw new Error('Replay ' + response.status)
      cache.set(id, await response.json())
    }
    if (generation !== token) return
    frames = cache.get(id)
    setStatus('ready')
    show(0)
  } catch (e) {
    if (generation === token) {
      setStatus('error')
      describe()
    }
  }
}
function sketch(size) {
  const { data } = ctx.getImageData(0, 0, 256, 256),
    mask = new Float64Array(size ** 2),
    stride = 256 / size
  for (let i = 0; i < 256 ** 2; i++)
    mask[Math.floor((i % 256) / stride) + size * Math.floor(i / (256 * stride))] += data[i * 4 + 3]
  return mask
}
function begin(clear) {
  if (clear || preset) ctx.clearRect(0, 0, 256, 256)
  preset = null
  frames = [blank]
  region = null
  reset()
}
function draw(a, b) {
  ctx.lineWidth = 21
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#f7f4e7'
  ctx.beginPath()
  ctx.moveTo(...a)
  ctx.lineTo(b[0] + 0.001, b[1])
  ctx.stroke()
}
function finish() {
  seal(sketch(64))
  projectScreen()
}
let prev = null
const pos = (e) => {
  const box = target.getBoundingClientRect()
  return [((e.clientX - box.left) * 256) / box.width, ((e.clientY - box.top) * 256) / box.height]
}
target.onpointerdown = (e) => {
  if (!e.isPrimary) return
  target.setPointerCapture(e.pointerId)
  begin(false)
  prev = pos(e)
  draw(prev, prev)
}
target.onpointermove = (e) => {
  if (!prev || !e.isPrimary) return
  const p = pos(e)
  draw(prev, p)
  prev = p
}
target.onlostpointercapture = () => {
  prev = null
  finish()
}
const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
function move(point, delta, s, m) {
  return point.map((x, i) => Math.max(-m, Math.min(m, x + s * delta[i])))
}
target.onkeydown = (e) => {
  if (arrows[e.key]) {
    e.preventDefault()
    cursor = move(
      cursor.map((x) => x - 128),
      arrows[e.key],
      12,
      120,
    ).map((x) => x + 128)
    target.parentNode.style.setProperty('--x', (cursor[0] * 100) / 256 + '%')
    target.parentNode.style.setProperty('--y', (cursor[1] * 100) / 256 + '%')
  }
  if (e.key === 'Enter') {
    begin(false)
    draw(cursor, cursor)
    finish()
  }
}
function run() {
  stop()
  rotation = 0
  const token = generation
  setStatus('solving')
  frames = [blank]
  show(0)
  function fail() {
    if (token === generation) {
      stop()
      setStatus('error')
      describe()
    }
  }
  try {
    worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' })
    worker.onerror = fail
    worker.onmessage = ({ data }) => {
      if (token !== generation) return
      if (data.error) {
        fail()
        return
      }
      if (data.done) {
        stop()
        if (frames.length < 2) {
          setStatus('error')
          describe()
          return
        }
        playback()
        return
      }
      if (!data.step) frames = []
      frames.push(data)
    }
    worker.postMessage(normalize(sketch(32)))
  } catch {
    fail()
  }
}
function playback() {
  if (status === 'playing') {
    clearTimeout(clock)
    setStatus('paused')
    describe()
    return
  }
  if (frames.length < 2 || status === 'solving') return
  setStatus('playing')
  if (index === frames.length - 1) show(0)
  describe()
  function advance() {
    if (status !== 'playing') return
    if (index + 1 === frames.length - 1) setStatus('done')
    show(index + 1)
    if (status === 'playing') clock = setTimeout(advance, Math.max(26, 2150 / frames.length))
  }
  clock = setTimeout(advance, 90)
}
shape.onclick = () => {
  if (status === 'playing' || (status === 'paused' && index > 0 && index < frames.length - 1)) playback()
  else if (preset) {
    if (status === 'error') select(preset)
    else {
      show(0)
      playback()
    }
  } else run()
}
play.onclick = playback
$('cancel').onclick = () => {
  stop()
  frames = [blank]
  show(0)
}
$('clear').onclick = () => begin(true)
$('reset').onclick = reset
$('lang').onclick = () => {
  zh = !zh
  translate()
}
$('rotate').onclick = () => {
  rotation = (rotation + 1) % 4
  show(index)
}
$('probe').onclick = () => {
  probe = !probe
  describe()
  paintScene()
  if (probe) stage.focus({ preventScroll: true })
}
stage.onpointerdown = (e) => {
  if (!probe) return
  stage.setPointerCapture(e.pointerId)
  focus = mapFocus(e.offsetX, e.offsetY)
  paintScene()
}
stage.onpointermove = (e) => {
  if (probe && stage.hasPointerCapture(e.pointerId)) {
    focus = mapFocus(e.offsetX, e.offsetY)
    paintScene()
  }
}
stage.onkeydown = (e) => {
  if (probe && arrows[e.key]) {
    e.preventDefault()
    focus = move(focus, arrows[e.key], 0.1, 0.88)
    paintScene()
  }
}
step.oninput = () => {
  clearTimeout(clock)
  setStatus(+step.value === frames.length - 1 ? 'done' : 'paused')
  show(+step.value)
}
wall.oninput = projectScreen
all('[data-view]').forEach(
  (b) =>
    (b.onclick = () => {
      view = b.dataset.view
      probe = false
      describe()
      paintScene()
    }),
)
all('[data-id]').forEach((b) => (b.onclick = () => select(b.dataset.id)))
document.onkeydown = (e) => {
  if (e.code === 'Space' && !e.repeat && !e.target.closest('input,button,summary,a')) {
    e.preventDefault()
    playback()
  }
}
$('save').onclick = () => {
  const input = {
    units: 'mm',
    wavelength: 589.3,
    index: 1.5,
    width: 20,
    screen: 24,
    z: 4 + Number(wall.value),
    cells: 256,
    heights: mesh(surface, 256),
    pixels: 64,
    side: 1024,
    seed: 1337,
    angle: 0,
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(input)], { type: 'application/json' }))
  a.download = 'plate-mm.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
all('[data-icon]').forEach((el) => icon(el, el.dataset.icon))
translate()
new ResizeObserver(paintScene).observe(stage)
select(preset)
