import { mkdirSync, writeFileSync } from 'node:fs'
import { makeTarget } from '../site/optics.mjs'
import { solve } from '../site/solver.mjs'
mkdirSync('work', { recursive: true })
mkdirSync('site/runs', { recursive: true })
const rows = []
for (const id of ['bloom', 'orbit', 'islands']) {
  const target = makeTarget(id, 64)
  for (const mode of ['smooth', 'free', 'repeat']) {
    const seed = mode === 'repeat' ? 1777 : 42
    const frames = solve(target, { seed, perturb: mode === 'repeat', constrained: mode !== 'free' })
    if (mode === 'smooth') {
      writeFileSync('site/runs/' + id + '.json', JSON.stringify(frames.map(({ ms, ...f }) => f)))
      record('flat', frames.slice(0, 1))
    }
    record(mode, frames)
    function record(mode, history) {
      const { n, h, loss, ms, step: steps, counts } = history.at(-1)
      rows.push({
        id,
        mode,
        seed,
        surface: { n, h },
        loss,
        ms,
        steps,
        history: history.map(({ h, ...r }) => r),
      })
      console.log({ id, mode, loss, ms, steps, miss: counts.miss })
      writeFileSync('work/runs.json', JSON.stringify(rows))
    }
  }
}
