// Builds src/legal/licenses.json from the packages actually installed, so the Licences page is generated, not hand-written.
// Run automatically before `npm run build` (see package.json "prebuild").
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

function describe(name, scope) {
  const p = join(root, 'node_modules', name, 'package.json')
  if (!existsSync(p)) return { name, scope, version: 'not installed', license: 'unknown', homepage: '' }
  const j = JSON.parse(readFileSync(p, 'utf8'))
  const license = typeof j.license === 'string' ? j.license : j.license?.type ?? (Array.isArray(j.licenses) ? j.licenses.map((l) => l.type).join(' OR ') : 'unknown')
  const repo = typeof j.repository === 'string' ? j.repository : j.repository?.url ?? ''
  return { name, scope, version: j.version, license, homepage: j.homepage || repo.replace(/^git\+/, '').replace(/\.git$/, '') }
}

const rows = [
  ...Object.keys(pkg.dependencies ?? {}).map((n) => describe(n, 'Included in the website')),
  ...Object.keys(pkg.devDependencies ?? {}).map((n) => describe(n, 'Build and test tooling only (not shipped to visitors)')),
].sort((a, b) => a.scope.localeCompare(b.scope) || a.name.localeCompare(b.name))

const out = join(root, 'src', 'legal')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'licenses.json'), JSON.stringify({ generatedAt: new Date().toISOString().slice(0, 10), packages: rows }, null, 2) + '\n')
console.log(`licenses.json: ${rows.length} packages`)
