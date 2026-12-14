// Node and pnpm per app.
//
// Every app pins its own toolchain, taken from the `engines` of Payload's template at that version:
//   apps/<app>/.nvmrc        exact Node version (newest LTS release that satisfies engines.node)
//   apps/<app>/package.json  "packageManager": "pnpm@<exact>" (used by corepack)
// When the matrix runs an app, it uses that Node (installed through nvm if needed) and pnpm through
// corepack shims, so v3 and v4 apps can need different versions without you switching anything.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { ROOT } from './shared.mjs'

// pnpm used when the template's engines.pnpm allows it (the root package.json's packageManager).
const DEFAULT_PNPM = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
).packageManager.split('@')[1]

// ---- minimal semver (enough for the ranges Payload uses: "^22.23.5 || >=26.13.1", "^9 || ^10") ----

const parse = (v) =>
  String(v)
    .replace(/^v/, '')
    .split('-')[0]
    .split('.')
    .map((n) => Number(n) || 0)
const cmp = (a, b) => {
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

function satisfiesOne(version, comparator) {
  const c = comparator.trim()
  if (!c || c === '*' || c === 'x') return true
  const m = /^(\^|~|>=|>|<=|<|=)?\s*v?([\d.x*]+)$/.exec(c)
  if (!m) throw new Error(`Unsupported version range "${comparator}"`)
  const [op = '', raw] = [m[1], m[2]]
  const parts = raw.split('.').filter((p) => p !== 'x' && p !== '*')
  const base = [...parts.map(Number), 0, 0, 0].slice(0, 3).join('.')
  const v = parse(version)
  const b = parse(base)
  switch (op) {
    case '>=':
      return cmp(version, base) >= 0
    case '>':
      return cmp(version, base) > 0
    case '<=':
      return cmp(version, base) <= 0
    case '<':
      return cmp(version, base) < 0
    case '~':
      return cmp(version, base) >= 0 && v[0] === b[0] && (parts.length < 2 || v[1] === b[1])
    case '^':
      return cmp(version, base) >= 0 && v[0] === b[0] && (b[0] !== 0 || v[1] === b[1])
    default: // "=" or bare: partial versions match their whole range ("10" -> 10.x)
      return parts.every((p, i) => v[i] === Number(p))
  }
}

export function satisfies(version, range = '*') {
  return String(range)
    .split('||')
    .some((set) =>
      set
        .trim()
        .split(/\s+/)
        .every((c) => satisfiesOne(version, c)),
    )
}

// ---- picking versions at scaffold time ----

let nodeIndex = null
function nodeReleases() {
  if (!nodeIndex) {
    const out = execFileSync('curl', ['-fsSL', 'https://nodejs.org/dist/index.json'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
    nodeIndex = JSON.parse(out)
  }
  return nodeIndex
}

// Preferred Node major: the oldest one Payload 4 supports and the last that bundles corepack. Using one
// major for every version keeps Node out of the comparison between v3 and v4.
export const PREFERRED_NODE_MAJOR = 24

/**
 * Exact Node version for an engines.node range: `override` if given (a major like "22" or an exact
 * version), else the newest PREFERRED_NODE_MAJOR release in range, else the newest LTS in range.
 */
export function pickNode(range = '*', override = null) {
  const releases = nodeReleases()
  if (override) {
    const hit = releases.find((r) => satisfies(r.version, override.replace(/^v/, '')))
    if (!hit) throw new Error(`No Node release matches --node ${override}`)
    if (!satisfies(hit.version, range))
      console.warn(`! Node ${hit.version} is outside this template's engines.node "${range}"`)
    return hit.version.replace(/^v/, '')
  }
  const preferred = releases.find(
    (r) => parse(r.version)[0] === PREFERRED_NODE_MAJOR && satisfies(r.version, range),
  )
  if (preferred) return preferred.version.replace(/^v/, '')
  const lts = releases.find((r) => r.lts && satisfies(r.version, range))
  const any = lts ?? releases.find((r) => satisfies(r.version, range))
  if (!any) throw new Error(`No Node release satisfies engines.node "${range}"`)
  return any.version.replace(/^v/, '')
}

let pnpmVersions = null
/** The repo's default pnpm if the range allows it, otherwise the newest pnpm in the range. */
export function pickPnpm(range = '*') {
  if (satisfies(DEFAULT_PNPM, range)) return DEFAULT_PNPM
  pnpmVersions ??= JSON.parse(
    execFileSync('npm', ['view', 'pnpm', 'versions', '--json'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  )
  const v = pnpmVersions
    .filter((x) => !x.includes('-') && satisfies(x, range))
    .sort(cmp)
    .at(-1)
  if (!v) throw new Error(`No pnpm release satisfies engines.pnpm "${range}"`)
  return v
}

// ---- running commands with an app's toolchain ----

const nvmDir = () => process.env.NVM_DIR || path.join(os.homedir(), '.nvm')
const toolchainCache = new Map()

/** Directory with the `node` binary of this version: the current one if it matches, else from nvm. */
function nodeBin(version) {
  if (cmp(process.version, version) === 0) return path.dirname(process.execPath)
  const nvm = path.join(nvmDir(), 'nvm.sh')
  if (!fs.existsSync(nvm)) {
    throw new Error(
      `This app needs Node ${version}, you run ${process.version}, and nvm was not found at ${nvm}. Install nvm or switch Node yourself.`,
    )
  }
  const script = `. "${nvm}" >/dev/null 2>&1 && (nvm which ${version} >/dev/null 2>&1 || nvm install ${version} >&2) && nvm which ${version}`
  const node = execFileSync('bash', ['-c', script], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
    .trim()
    .split('\n')
    .at(-1)
  if (!node || !fs.existsSync(node)) throw new Error(`nvm could not provide Node ${version}`)
  return path.dirname(node)
}

/**
 * Environment for running commands in an app: its Node first on PATH, and `pnpm` shims from that Node's
 * corepack (which then uses the app's "packageManager" version). Throws with a readable message on failure.
 */
export function appEnv(appDir) {
  const nvmrc = path.join(appDir, '.nvmrc')
  const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'))
  const node = fs.existsSync(nvmrc)
    ? fs.readFileSync(nvmrc, 'utf8').trim().replace(/^v/, '')
    : process.version.slice(1)
  const key = `${node}|${pkg.packageManager ?? ''}`
  if (toolchainCache.has(key)) return toolchainCache.get(key)

  const bin = nodeBin(node)
  const shims = path.join(ROOT, '.toolchain', `node-${node}`)
  const base = {
    ...process.env,
    PATH: [shims, bin, process.env.PATH].join(path.delimiter),
    COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
  }
  // pnpm sets npm_config_* for child processes; don't let the outer pnpm leak into the app's own pnpm
  for (const k of Object.keys(base))
    if (k.startsWith('npm_config_') || k === 'npm_execpath') delete base[k]
  if (!fs.existsSync(path.join(shims, 'pnpm'))) {
    fs.mkdirSync(shims, { recursive: true })
    const corepack = path.join(bin, process.platform === 'win32' ? 'corepack.cmd' : 'corepack')
    if (!fs.existsSync(corepack)) {
      // Node 25+ no longer bundles corepack: install it into that Node's global packages
      execFileSync(path.join(bin, 'npm'), ['install', '-g', 'corepack'], {
        env: base,
        stdio: 'inherit',
      })
    }
    execFileSync(corepack, ['enable', '--install-directory', shims, 'pnpm'], {
      env: base,
      stdio: 'inherit',
    })
  }
  const result = { env: base, node, pnpm: pkg.packageManager?.split('@')[1] ?? 'unpinned' }
  toolchainCache.set(key, result)
  return result
}
