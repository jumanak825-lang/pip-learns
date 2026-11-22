// Windows: a lowercase drive letter in cwd (c:\ vs C:\) makes Vitest load twice and fail.
// Normalize it, then run Vitest.
import { spawnSync } from 'node:child_process'

const cwd = process.cwd().replace(/^([a-z]):/, (_, d) => `${d.toUpperCase()}:`)
const r = spawnSync('npx', ['vitest', 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit', shell: true })
process.exit(r.status ?? 1)
