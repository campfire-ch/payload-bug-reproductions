import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

// Files in repro/ that belong to one version and are never copied between apps.
export const SHARED_EXCLUDE = ['config.ts', 'payload-types.ts']

export function listApps() {
  const dir = path.join(ROOT, 'apps')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((d) => fs.existsSync(path.join(dir, d, 'package.json')))
    .map((d) => {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, d, 'package.json'), 'utf8'))
      return { name: d, dir: path.join(dir, d), meta: pkg.repro ?? {} }
    })
    .sort((a, b) => compareVersions(a.meta, b.meta))
}

/** Order by major.minor.patch, prereleases before the stable release, then by publish date. */
export function compareVersions(a, b) {
  const nums = (v = '') => v.split('-')[0].split('.').map(Number)
  const [x, y] = [nums(a.version), nums(b.version)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] || 0) - (y[i] || 0)
  const pa = String(a.version).includes('-')
  const pb = String(b.version).includes('-')
  if (pa !== pb) return pa ? -1 : 1
  return Date.parse(a.publishedAt ?? 0) - Date.parse(b.publishedAt ?? 0)
}

function readMeta(appDir) {
  return JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8')).repro ?? {}
}

/** Files of fromApp/repro that are shared between versions (relative to repro/). */
export function sharedFiles(fromApp) {
  const repro = path.join(fromApp, 'repro')
  const templateCollections = new Set(readMeta(fromApp).templateCollections ?? [])
  const out = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name)
      const rel = path.relative(repro, abs)
      if (entry.isDirectory()) walk(abs)
      else if (SHARED_EXCLUDE.includes(rel)) continue
      else if (path.dirname(rel) === 'collections' && templateCollections.has(entry.name)) continue
      else out.push(rel)
    }
  }
  walk(repro)
  return out
}

/**
 * Copy the shared repro files from one app to another. Returns { copied, kept }.
 * Files listed in the target's package.json under repro.localFiles (paths relative to repro/) are kept:
 * that version needs its own copy, e.g. because the API differs between Payload 3 and 4.
 */
export function copyShared(fromApp, toApp) {
  const local = new Set(readMeta(toApp).localFiles ?? [])
  const files = sharedFiles(fromApp).filter((rel) => !local.has(rel))
  for (const rel of files) {
    const dest = path.join(toApp, 'repro', rel)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(path.join(fromApp, 'repro', rel), dest)
  }
  return { copied: files, kept: [...local] }
}
