#!/usr/bin/env node
// Run the reproduction in every app and report, per version, whether the bug reproduces.
//
//   node scripts/matrix.mjs [--e2e | --e2e-auto] [--no-install] [--write] [--json <file>] [apps/<app>...]
//   node scripts/matrix.mjs --report <result.json...> [--write]     (merge results, e.g. from CI jobs)
//
// Convention (see repro/int.spec.ts): tests under describe('sanity') must pass everywhere; every other
// test asserts the CORRECT behaviour. So per version:
//   🐛 reproduced      a bug test failed (sanity passed)
//   ✅ not reproduced  all bug tests passed
//   ⚠️ setup error     sanity failed, the suite crashed, or no results: the run proves nothing
// Before the tests, each app's types are regenerated (payload generate:types) and checked with tsc --noEmit.
// A type error is a setup error: fix it, don't hide it.
// --e2e-auto runs the Playwright tests only for apps whose repro/e2e.spec.ts differs from the starter file.
// --write puts the table into README.md between <!-- matrix:start --> and <!-- matrix:end -->.
// Exit code is 1 when a version reproduces the bug or has a setup error, like a failing test run in Payload's CI
// (the table tells the two apart). --report always exits 0: the per-version runs carry the failure.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { ROOT, compareVersions, listApps } from './lib/shared.mjs'
import { appEnv } from './lib/toolchain.mjs'

const args = process.argv.slice(2)
const take = (name) => {
  const i = args.indexOf(name)
  if (i < 0) return false
  args.splice(i, 1)
  return true
}
const takeValue = (name) => {
  const i = args.indexOf(name)
  if (i < 0) return null
  return args.splice(i, 2)[1]
}

const e2eAuto = take('--e2e-auto')
const e2e = take('--e2e')
const noInstall = take('--no-install')
const write = take('--write')
const report = take('--report')
const jsonOut = takeValue('--json')

const ICON = {
  ok: '✅ ok',
  'type-error': '⚠️ type errors',
  reproduced: '🐛 reproduced',
  'not-reproduced': '✅ not reproduced',
  'setup-error': '⚠️ setup error',
  'no-test': '— no bug test',
  skipped: '— not run',
}

let appBaseEnv = process.env
function run(cmd, cmdArgs, cwd, env = {}, { capture = false } = {}) {
  console.log(`\n$ (${path.relative(ROOT, cwd)}) ${cmd} ${cmdArgs.join(' ')}`)
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    encoding: 'utf8',
    env: { ...appBaseEnv, ...env },
    shell: process.platform === 'win32',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  })
  if (capture) process.stdout.write(`${res.stdout ?? ''}${res.stderr ?? ''}`)
  return capture
    ? { output: `${res.stdout ?? ''}${res.stderr ?? ''}`, status: res.status ?? 1 }
    : (res.status ?? 1)
}

// payload-types.ts must match the repro's config, or tsc reports errors that are not real.
function typecheck(dir) {
  if (run('pnpm', ['generate:types'], dir) !== 0)
    return { status: 'type-error', detail: 'payload generate:types failed' }
  const { output, status } = run('pnpm', ['exec', 'tsc', '--noEmit'], dir, {}, { capture: true })
  if (status === 0) return { status: 'ok', detail: '' }
  const errors = output.split('\n').filter((l) => /error TS\d+/.test(l))
  return {
    status: 'type-error',
    detail: `${errors.length} error(s), first: ${firstLine(errors[0]) || firstLine(output)}`,
  }
}

function classify(tests, crashed, crashMessage) {
  const sanity = tests.filter((t) => t.path[0] === 'sanity')
  const bug = tests.filter((t) => t.path[0] !== 'sanity' && t.status !== 'skipped')
  const failed = (list) => list.filter((t) => t.status === 'failed')
  if (crashed || !sanity.length || failed(sanity).length) {
    const why = crashed
      ? crashMessage || 'test run crashed'
      : !sanity.length
        ? 'no sanity test ran'
        : failed(sanity)
            .map((t) => `${t.path.join(' › ')}: ${t.error}`)
            .join('; ')
    return { status: 'setup-error', detail: why }
  }
  if (!bug.length) return { status: 'no-test', detail: '' }
  const bugFailed = failed(bug)
  if (bugFailed.length) {
    return {
      status: 'reproduced',
      detail: bugFailed.map((t) => `${t.path.at(-1)}: ${t.error}`).join('; '),
    }
  }
  return { status: 'not-reproduced', detail: `${bug.length} bug test(s) passed` }
}

const firstLine = (s = '') =>
  String(s)
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .find((l) => l.trim())
    ?.trim()
    .slice(0, 200) ?? ''

function readVitest(file) {
  if (!fs.existsSync(file))
    return classify([], true, 'vitest wrote no results (crashed before running?)')
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  const tests = []
  let crash = null
  for (const suite of json.testResults ?? []) {
    if (
      suite.status === 'failed' &&
      !(suite.assertionResults ?? []).some((a) => a.status === 'failed')
    ) {
      crash = firstLine(suite.message) || 'test file failed to load'
    }
    for (const a of suite.assertionResults ?? []) {
      const status = a.status === 'passed' ? 'passed' : a.status === 'failed' ? 'failed' : 'skipped'
      tests.push({
        path: [...a.ancestorTitles, a.title],
        status,
        error: firstLine(a.failureMessages?.[0]),
      })
    }
  }
  return classify(tests, !!crash, crash)
}

function readPlaywright(file) {
  if (!fs.existsSync(file))
    return classify([], true, 'playwright wrote no results (dev server did not start?)')
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  const tests = []
  const walk = (suite, titles) => {
    const here = suite.title && !suite.title.endsWith('.ts') ? [...titles, suite.title] : titles
    for (const spec of suite.specs ?? []) {
      const all = spec.tests ?? []
      const skipped = all.length && all.every((t) => t.status === 'skipped')
      const result = all.flatMap((t) => t.results ?? []).find((r) => r.error)
      tests.push({
        path: [...here, spec.title],
        status: skipped ? 'skipped' : spec.ok ? 'passed' : 'failed',
        error: firstLine(result?.error?.message),
      })
    }
    for (const child of suite.suites ?? []) walk(child, here)
  }
  for (const s of json.suites ?? []) walk(s, [])
  const crash = (json.errors ?? []).map((e) => firstLine(e.message)).find(Boolean)
  return classify(tests, !!crash, crash)
}

function runApp(app) {
  const out = path.join(app.dir, '.matrix')
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const result = {
    app: app.name,
    ...pick(app.meta),
    types: null,
    int: null,
    e2e: { status: 'skipped', detail: '' },
  }

  try {
    const tc = appEnv(app.dir)
    appBaseEnv = tc.env
    result.toolchain = { node: tc.node, pnpm: tc.pnpm }
    console.log(`\n== ${app.name}: Node ${tc.node}, pnpm ${tc.pnpm}`)
  } catch (err) {
    result.int = { status: 'setup-error', detail: `toolchain: ${firstLine(err.message)}` }
    return result
  }

  if (!noInstall) {
    const lock = fs.existsSync(path.join(app.dir, 'pnpm-lock.yaml'))
    if (
      run(
        'pnpm',
        ['install', lock && process.env.CI ? '--frozen-lockfile' : '--no-frozen-lockfile'],
        app.dir,
      ) !== 0
    ) {
      result.int = { status: 'setup-error', detail: 'pnpm install failed' }
      return result
    }
  }

  result.types = typecheck(app.dir)

  run(
    'pnpm',
    [
      'test:int',
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${path.join(out, 'int.json')}`,
    ],
    app.dir,
  )
  result.int = readVitest(path.join(out, 'int.json'))

  const starterE2E = fs.readFileSync(path.join(ROOT, 'template/repro/e2e.spec.ts'), 'utf8')
  const customE2E = fs.readFileSync(path.join(app.dir, 'repro/e2e.spec.ts'), 'utf8') !== starterE2E
  if (e2e || (e2eAuto && customE2E)) {
    run('pnpm', ['generate:importmap'], app.dir)
    run(
      'pnpm',
      ['exec', 'playwright', 'install', ...(process.env.CI ? ['--with-deps'] : []), 'chromium'],
      app.dir,
    )
    run('pnpm', ['test:e2e', '--reporter=list,json'], app.dir, {
      PLAYWRIGHT_JSON_OUTPUT_NAME: path.join(out, 'e2e.json'),
    })
    result.e2e = readPlaywright(path.join(out, 'e2e.json'))
  }
  return result
}

function pick(meta) {
  return {
    spec: meta.spec,
    version: meta.version,
    channel: meta.channel,
    publishedAt: meta.publishedAt,
    db: meta.db,
    template: meta.template,
  }
}

function overall(r) {
  const s = [r.int?.status, r.e2e?.status]
  if (s.includes('setup-error') || r.types?.status === 'type-error') return 'setup-error'
  if (s.includes('reproduced')) return 'reproduced'
  if (s.includes('not-reproduced')) return 'not-reproduced'
  return 'no-test'
}

function markdown(results) {
  const showE2E = results.some((r) => r.e2e?.status && r.e2e.status !== 'skipped')
  const date = new Date().toISOString().slice(0, 10)
  const head = showE2E
    ? '| Asked for | Version | Result | Types | Integration | E2E |\n|---|---|---|---|---|---|'
    : '| Asked for | Version | Result | Types | Integration |\n|---|---|---|---|---|'
  const rows = results.map((r) => {
    const cells = [
      `\`${r.spec ?? ''}\``,
      `[\`${r.version}\`](apps/${r.app})`,
      `**${ICON[overall(r)]}**`,
      ICON[r.types?.status] ?? '—',
      ICON[r.int?.status] ?? '',
    ]
    if (showE2E) cells.push(ICON[r.e2e?.status] ?? '')
    return `| ${cells.join(' | ')} |`
  })
  const details = results
    .flatMap((r) => [
      r.types?.status === 'type-error' ? `- \`${r.version}\` types: ${r.types.detail}` : null,
      r.int?.detail && r.int.status !== 'not-reproduced'
        ? `- \`${r.version}\` integration: ${r.int.detail}`
        : null,
      r.e2e?.detail && r.e2e.status !== 'not-reproduced'
        ? `- \`${r.version}\` e2e: ${r.e2e.detail}`
        : null,
    ])
    .filter(Boolean)
  const db = [...new Set(results.map((r) => r.db).filter(Boolean))].join(', ')
  const nodes = [...new Set(results.map((r) => r.toolchain?.node).filter(Boolean))].join(', ')
  return [
    `_Run on ${date}${db ? `, database: ${db}` : ''}${nodes ? `, Node ${nodes}` : ''}. Tests assert the correct behaviour, so a failing test means the bug is present._`,
    '',
    head,
    ...rows,
    ...(details.length
      ? ['', '<details><summary>Failures</summary>', '', ...details, '', '</details>']
      : []),
  ].join('\n')
}

function writeReadme(md) {
  const file = path.join(ROOT, 'README.md')
  const text = fs.readFileSync(file, 'utf8')
  const re = /<!-- matrix:start -->[\s\S]*?<!-- matrix:end -->/
  const block = `<!-- matrix:start -->\n${md}\n<!-- matrix:end -->`
  fs.writeFileSync(
    file,
    re.test(text) ? text.replace(re, block) : `${text.trimEnd()}\n\n## Results\n\n${block}\n`,
  )
  console.log('README.md updated')
}

let results
if (report) {
  results = args.flatMap((f) => [JSON.parse(fs.readFileSync(f, 'utf8'))].flat())
  results.sort(compareVersions)
} else {
  const all = listApps()
  const wanted = args.length ? args.map((a) => path.basename(a)) : all.map((a) => a.name)
  const apps = all.filter((a) => wanted.includes(a.name))
  if (!apps.length) {
    console.error('No apps found. Scaffold some first: node scripts/scaffold.mjs <spec...>')
    process.exit(2)
  }
  results = apps.map(runApp)
}

const md = markdown(results)
console.log(`\n${md}\n`)
if (jsonOut)
  fs.writeFileSync(jsonOut, JSON.stringify(results.length === 1 ? results[0] : results, null, 2))
if (process.env.GITHUB_STEP_SUMMARY && report)
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Bug reproduction matrix\n\n${md}\n`)
if (write) writeReadme(md)
process.exit(
  !report && results.some((r) => ['reproduced', 'setup-error'].includes(overall(r))) ? 1 : 0,
)
