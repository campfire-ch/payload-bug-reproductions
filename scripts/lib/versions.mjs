// Resolve human version specs ("3.94.2", "v3-latest", "v4-beta", "v4-canary", "latest", "beta", "canary")
// to exact published `payload` versions, and find the git ref of the Payload monorepo that matches them.
import { execFileSync } from 'node:child_process'

const PAYLOAD_REPO = 'https://github.com/payloadcms/payload'

let registryCache = null

function npmView(args) {
  const out = execFileSync('npm', ['view', ...args, '--json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return JSON.parse(out)
}

export function registry() {
  if (!registryCache) {
    const data = npmView(['payload', 'time', 'dist-tags'])
    const { created, modified, ...time } = data.time
    registryCache = { distTags: data['dist-tags'], time }
  }
  return registryCache
}

function parse(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(v)
  if (!m) return null
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? null }
}

function cmpStable(a, b) {
  const pa = parse(a)
  const pb = parse(b)
  return pa.major - pb.major || pa.minor - pb.minor || pa.patch - pb.patch
}

/**
 * @param {string} spec
 * @returns {{ spec: string, version: string, channel: 'stable' | 'beta' | 'canary' | 'other' }}
 */
export function resolveSpec(spec) {
  const { distTags, time } = registry()
  const raw = spec.trim()
  const s = raw.toLowerCase().replace(/^v(?=\d)/, '')
  const versions = Object.keys(time)

  const channelOf = (v) => {
    const p = parse(v)
    if (!p?.pre) return 'stable'
    if (p.pre.startsWith('beta')) return 'beta'
    if (p.pre.startsWith('canary')) return 'canary'
    return 'other'
  }

  // exact version
  if (time[s]) return { spec: raw, version: s, channel: channelOf(s) }

  // bare dist-tag: latest / beta / canary
  if (distTags[s]) return { spec: raw, version: distTags[s], channel: channelOf(distTags[s]) }

  // <major>[-latest|-stable|-beta|-canary], e.g. "3", "3-latest", "4-beta", "4-canary"
  const m = /^(\d+)(?:[-.](latest|stable|beta|canary))?$/.exec(s)
  if (m) {
    const major = +m[1]
    const channel = !m[2] || m[2] === 'latest' || m[2] === 'stable' ? 'stable' : m[2]
    const candidates = versions.filter((v) => parse(v)?.major === major && channelOf(v) === channel)
    if (!candidates.length) {
      throw new Error(`No ${channel} release of payload ${major}.x found for spec "${raw}"`)
    }
    const version =
      channel === 'stable'
        ? candidates.sort(cmpStable).at(-1)
        : // prerelease numbering is not monotonic (canary.39 vs canary.20261213): newest by publish time
          candidates.sort((a, b) => Date.parse(time[a]) - Date.parse(time[b])).at(-1)
    return { spec: raw, version, channel }
  }

  throw new Error(
    `Cannot resolve "${raw}". Use an exact version (3.94.2), a dist-tag (latest, beta, canary) or <major>-<latest|beta|canary> (v3-latest, v4-beta).`,
  )
}

export function publishedAt(version) {
  return registry().time[version]
}

let tagCache = null
function remoteTags() {
  if (!tagCache) {
    const out = execFileSync('git', ['ls-remote', '--tags', '--refs', PAYLOAD_REPO], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
    tagCache = new Set(
      out
        .split('\n')
        .map((l) => l.split('refs/tags/')[1])
        .filter(Boolean),
    )
  }
  return tagCache
}

/**
 * Git ref of payloadcms/payload whose `templates/blank` matches this version.
 * Released versions are tagged `v<version>`. Date-stamped canaries are not tagged,
 * so they fall back to the branch they are cut from (`main` for the newest major, `<major>.x` otherwise).
 */
export function templateRef(version) {
  const tag = `v${version}`
  if (remoteTags().has(tag)) return { ref: tag, exact: true }
  const major = parse(version).major
  const mainMajor = parse(registry().distTags.canary ?? registry().distTags.latest).major
  return { ref: major >= mainMajor ? 'main' : `${major}.x`, exact: false }
}
