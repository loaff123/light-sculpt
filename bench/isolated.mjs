import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deepStrictEqual } from 'node:assert'

// Only an anonymous scene crosses into this process. Never copy a solver
// checkpoint, target, run name or project directory into the working directory.
export function independent(scene) {
  const cwd = mkdtempSync(join(tmpdir(), 'optic-'))
  const script = join(cwd, 'trace.mjs')
  const input = join(cwd, 'input.json')
  const output = join(cwd, 'output.json')
  try {
    copyFileSync(new URL('../verify/trace.mjs', import.meta.url), script)
    writeFileSync(input, JSON.stringify(scene))
    deepStrictEqual(readdirSync(cwd).sort(), ['input.json', 'trace.mjs'])
    execFileSync(
      process.execPath,
      [
        '--permission',
        '--allow-fs-read=' + script,
        '--allow-fs-read=' + input,
        '--allow-fs-write=' + output,
        script,
        input,
        output,
      ],
      { cwd, windowsHide: true, env: { SystemRoot: process.env.SystemRoot } },
    )
    return JSON.parse(readFileSync(output, 'utf8'))
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}
