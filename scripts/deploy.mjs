// Deploy hosting with retries: Firebase Hosting sometimes answers a release with HTTP 5xx.
// Usage: npm run deploy  (builds first). Extra args pass through, e.g. --only hosting,firestore
import { spawnSync } from 'node:child_process'
const only = process.argv.slice(2).length ? process.argv.slice(2) : ['--only', 'hosting']
for (let i = 1; i <= 4; i++) {
  const r = spawnSync('npx', ['-y', 'firebase-tools@15.37.0', 'deploy', ...only, '--non-interactive'], { encoding: 'utf8', shell: true })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  process.stdout.write(out)
  if (r.status === 0) process.exit(0)
  if (!/HTTP Error: 5\d\d|ECONNRESET|ETIMEDOUT|socket hang up/i.test(out) || i === 4) process.exit(r.status ?? 1)
  const wait = 10 * i
  console.log(`\n[deploy] Firebase server error, retrying in ${wait}s (try ${i + 1} of 4)`)
  await new Promise((res) => setTimeout(res, wait * 1000))
}
