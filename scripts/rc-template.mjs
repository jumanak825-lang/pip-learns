// Writes remoteconfig.template.json from src/config/remoteDefaults.ts for Firebase console import
// (Remote Config, menu, Publish from a file). Empty strings keep the in-app default.
import { readFileSync, writeFileSync } from 'node:fs'
const src = readFileSync(new URL('../src/config/remoteDefaults.ts', import.meta.url), 'utf8')
const body = src.slice(src.indexOf('{', src.indexOf('REMOTE_DEFAULTS')), src.lastIndexOf('}') + 1)
const REMOTE_DEFAULTS = Function(`return (${body})`)()
const parameters = {}
for (const [key, v] of Object.entries(REMOTE_DEFAULTS)) {
  const valueType = typeof v === 'boolean' ? 'BOOLEAN' : typeof v === 'number' ? 'NUMBER' : 'STRING'
  parameters[key] = { defaultValue: v === '' ? { useInAppDefault: true } : { value: String(v) }, valueType }
}
writeFileSync(new URL('../remoteconfig.template.json', import.meta.url), JSON.stringify({ parameters }, null, 2) + '\n')
console.log(Object.keys(parameters).length, 'parameters')
