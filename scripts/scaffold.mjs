#!/usr/bin/env node
// Create one minimal Payload app per version under apps/.
//
//   node scripts/scaffold.mjs [--db mongodb|sqlite] [--node <major|version>] [--force] [--from apps/<existing>] <spec...>
//
// <spec> is an exact version (3.94.2), a dist-tag (latest, beta, canary) or <major>-<latest|beta|canary>
// (v3-latest, v4-beta, v4-canary). Each app is Payload's own `templates/blank` at the matching git ref,
// pinned to the exact published version, with a repro/ folder shaped like test/_community.
// --from copies the shared repro files of an existing app into the new ones.
// --db defaults to mongodb, like Payload's own test suite. --node overrides the Node version picked from
// the template's engines (see scripts/lib/toolchain.mjs); pnpm is pinned through "packageManager".
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { publishedAt, resolveSpec, templateRef } from './lib/versions.mjs'
import { ROOT, SHARED_EXCLUDE, copyShared } from './lib/shared.mjs'
import { pickNode, pickPnpm } from './lib/toolchain.mjs'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  if (i < 0) return fallback
  const [, value] = args.splice(i, 2)
  return value
}
const flag = (name) => {
  const i = args.indexOf(name)
  if (i < 0) return false
  args.splice(i, 1)
  return true
}

const db = opt('--db', 'mongodb')
const nodeOverride = opt('--node', null)
const from = opt('--from', null)
const force = flag('--force')
const specs = args
if (!specs.length || !['sqlite', 'mongodb'].includes(db)) {
  console.error(
    'usage: node scripts/scaffold.mjs [--db mongodb|sqlite] [--node <major|version>] [--force] [--from apps/<app>] <spec...>',
  )
  process.exit(2)
}

const TEMPLATE_DROP = [
  'Dockerfile',
  'docker-compose.yml',
  '.yarnrc',
  '.env.example',
  'README.md',
  'tests',
]

function sh(cmd, argv, cwd) {
  return execFileSync(cmd, argv, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

const templateCache = new Map()
function fetchTemplate(ref) {
  if (templateCache.has(ref)) return templateCache.get(ref)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'payload-template-'))
  sh('git', [
    'clone',
    '-q',
    '--depth',
    '1',
    '--filter=blob:none',
    '--sparse',
    '--branch',
    ref,
    'https://github.com/payloadcms/payload',
    dir,
  ])
  sh('git', ['sparse-checkout', 'set', '--no-cone', 'templates/blank/'], dir)
  const commit = sh('git', ['rev-parse', 'HEAD'], dir).trim()
  const result = { dir: path.join(dir, 'templates/blank'), commit }
  templateCache.set(ref, result)
  return result
}

function replaceOnce(text, pattern, replacement, what) {
  const next = text.replace(pattern, replacement)
  if (next === text)
    throw new Error(
      `Could not patch ${what}: pattern ${pattern} not found. The blank template changed; update scripts/scaffold.mjs.`,
    )
  return next
}

function patchConfig(src) {
  let c = src
  if (db === 'sqlite') {
    c = replaceOnce(
      c,
      /import \{ mongooseAdapter \} from '@payloadcms\/db-mongodb'\n/,
      `import { sqliteAdapter } from '@payloadcms/db-sqlite'\n`,
      'db import',
    )
    c = replaceOnce(
      c,
      /db: mongooseAdapter\(\{[\s\S]*?\}\),/,
      `db: sqliteAdapter({\n    client: { url: process.env.DATABASE_URL || 'file:./.db/dev.db' },\n  }),`,
      'db adapter',
    )
  }
  if (db === 'mongodb') {
    // like test/generateDatabaseAdapter.ts in the Payload repo: build indexes before Payload is ready,
    // otherwise the first writes can race the index builds ("Unable to acquire IX lock")
    c = replaceOnce(
      c,
      /db: mongooseAdapter\(\{\n(\s*)/,
      `db: mongooseAdapter({\n$1ensureIndexes: true,\n$1`,
      'mongodb ensureIndexes',
    )
  }
  c = replaceOnce(
    c,
    /process\.env\.PAYLOAD_SECRET \|\| ''/,
    `process.env.PAYLOAD_SECRET || 'payload-repro-secret'`,
    'secret',
  )
  c = replaceOnce(
    c,
    /(\n(\s*)user: Users\.slug,)/,
    `$1\n$2// like Payload's test suite: no login needed in the admin panel\n$2autoLogin: { email: devUser.email, password: devUser.password },`,
    'admin.autoLogin',
  )
  c = replaceOnce(c, /(\n(\s*)editor: lexicalEditor\([^)]*\),)/, `$1\n$2onInit: seed,`, 'onInit')
  // buildConfig({ ... })  ->  buildConfig(applyRepro({ ... }))
  const lines = c.split('\n')
  const start = lines.findIndex((l) => l.startsWith('export default buildConfig({'))
  const end = lines.findLastIndex((l) => l.startsWith('})'))
  if (start < 0 || end <= start) throw new Error('Could not find the buildConfig({ ... }) call')
  for (let i = start + 1; i < end; i++) if (lines[i]) lines[i] = `  ${lines[i]}`
  lines.splice(end, 1, `  }),`, `)${lines[end].slice(2)}`)
  lines.splice(start, 1, 'export default buildConfig(', '  applyRepro({')
  // add our imports after the last import
  const lastImport = lines.findLastIndex((l) => l.startsWith('import '))
  lines.splice(
    lastImport + 1,
    0,
    `import { devUser } from './credentials'`,
    `import { applyRepro } from './repro.config'`,
    `import { seed } from './seed'`,
  )
  return lines.join('\n')
}

function patchPackageJson(pkg, meta) {
  pkg.name = `payload-repro-v${meta.version}`
  pkg.description = `Payload ${meta.version} bug reproduction`
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, range] of Object.entries(pkg[field] ?? {})) {
      if (String(range).startsWith('workspace:')) pkg[field][name] = meta.version
    }
  }
  if (db === 'sqlite') {
    delete pkg.dependencies['@payloadcms/db-mongodb']
    pkg.dependencies['@payloadcms/db-sqlite'] = meta.version
  } else {
    pkg.devDependencies['mongodb-memory-server'] = '^12.0.0'
    pkg.pnpm ??= {}
    pkg.pnpm.onlyBuiltDependencies = [
      ...new Set([...(pkg.pnpm.onlyBuiltDependencies ?? []), 'mongodb-memory-server']),
    ]
  }
  pkg.dependencies = Object.fromEntries(
    Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)),
  )
  pkg.scripts.dev = `node repro-db.mjs dev -- ${pkg.scripts.dev}`
  pkg.scripts['test:int'] = `node repro-db.mjs int -- ${pkg.scripts['test:int']}`
  delete pkg.scripts.devsafe
  pkg.packageManager = `pnpm@${meta.toolchain.pnpm}`
  pkg.repro = meta
  return pkg
}

fs.mkdirSync(path.join(ROOT, 'apps'), { recursive: true })
const created = []

for (const spec of specs) {
  const { version, channel } = resolveSpec(spec)
  const appDir = path.join(ROOT, 'apps', `v${version}`)
  const rel = path.relative(ROOT, appDir)
  if (fs.existsSync(appDir)) {
    if (!force) {
      console.log(`- ${spec} -> ${version}: ${rel} already exists (use --force to recreate)`)
      continue
    }
    fs.rmSync(appDir, { recursive: true, force: true })
  }

  const { ref, exact } = templateRef(version)
  const template = fetchTemplate(ref)

  fs.cpSync(template.dir, appDir, {
    recursive: true,
    filter: (p) => !TEMPLATE_DROP.includes(path.relative(template.dir, p)),
  })

  // src/payload.config.ts + src/collections -> repro/ (same shape as test/_community)
  const repro = path.join(appDir, 'repro')
  fs.mkdirSync(repro, { recursive: true })
  const templateCollections = fs.readdirSync(path.join(appDir, 'src/collections'))
  fs.renameSync(path.join(appDir, 'src/collections'), path.join(repro, 'collections'))
  const config = fs.readFileSync(path.join(appDir, 'src/payload.config.ts'), 'utf8')
  fs.writeFileSync(path.join(repro, 'config.ts'), patchConfig(config))
  fs.rmSync(path.join(appDir, 'src/payload.config.ts'))
  // The blank homepage imports @/payload.config (src/payload.config.ts). Point it at the moved config.
  const homePage = path.join(appDir, 'src/app/(frontend)/page.tsx')
  if (fs.existsSync(homePage)) {
    fs.writeFileSync(
      homePage,
      fs
        .readFileSync(homePage, 'utf8')
        .replaceAll("from '@/payload.config'", "from '@payload-config'"),
    )
  }
  if (fs.existsSync(path.join(appDir, 'src/payload-types.ts'))) {
    fs.renameSync(path.join(appDir, 'src/payload-types.ts'), path.join(repro, 'payload-types.ts'))
  }

  // harness files
  fs.cpSync(path.join(ROOT, 'template/repro'), repro, { recursive: true })
  fs.cpSync(path.join(ROOT, 'template/app'), appDir, { recursive: true })

  // @payload-config -> repro/config.ts
  const tsconfigPath = path.join(appDir, 'tsconfig.json')
  const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf8'))
  tsconfig.compilerOptions.paths['@payload-config'] = ['./repro/config.ts']
  fs.writeFileSync(tsconfigPath, `${JSON.stringify(tsconfig, null, 2)}\n`)

  const pkgPath = path.join(appDir, 'package.json')
  const templatePkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  const meta = {
    spec,
    version,
    channel,
    publishedAt: publishedAt(version),
    template: { ref, commit: template.commit, exactMatch: exact },
    db,
    toolchain: {
      node: pickNode(templatePkg.engines?.node, nodeOverride),
      pnpm: pickPnpm(templatePkg.engines?.pnpm),
    },
    templateCollections,
  }
  const pkg = patchPackageJson(templatePkg, meta)
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  fs.writeFileSync(path.join(appDir, '.nvmrc'), `${meta.toolchain.node}\n`)

  fs.appendFileSync(path.join(appDir, '.gitignore'), '\n# repro\n/.db/\n')

  if (from) copyShared(path.resolve(ROOT, from), appDir)

  created.push(meta)
  console.log(
    `+ ${spec} -> ${version} (${channel}) in ${rel}, template ${ref}${exact ? '' : ` @ ${template.commit.slice(0, 7)} (no tag for this version)`}, ${db}, Node ${meta.toolchain.node}, pnpm ${meta.toolchain.pnpm}`,
  )
}

if (created.length) {
  console.log(`\nNext: put the bug in one app's repro/ folder, then copy it to the others:`)
  console.log(`  node scripts/sync.mjs apps/v${created[0].version}`)
  console.log(
    `Shared files: everything in repro/ except ${SHARED_EXCLUDE.join(', ')} and the template's own collections.`,
  )
}
