import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
export const files = [
  '.nojekyll',
  'index.html',
  'mark.svg',
  'app.css',
  'app.mjs',
  'scene.mjs',
  'labels.mjs',
  'optics.mjs',
  'solver.mjs',
  'worker.mjs',
  'runs/bloom.json',
  'runs/islands.json',
  'runs/orbit.json',
]
function entries(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => (f.parentPath + '/' + f.name).replaceAll('\\', '/').slice(root.length + 1))
}
function validate(root) {
  for (const f of entries(root))
    if (!files.includes(f)) throw new Error('Unexpected file in ' + root + ': ' + f)
}
mkdirSync('dist/runs', { recursive: true })
validate('site')
validate('dist')
for (const f of files) {
  const data = readFileSync('site/' + f)
  if (f.endsWith('.json') && JSON.parse(data).length < 2) throw new Error('Missing steps for ' + f)
  writeFileSync('dist/' + f, data)
}
console.log('Built ' + files.length + ' local files in dist/')
