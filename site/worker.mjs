import { solve } from './solver.mjs'
self.onmessage = ({ data }) => {
  try {
    solve(data, { fast: true, onFrame: (frame) => self.postMessage(frame) })
    self.postMessage({ done: true })
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
