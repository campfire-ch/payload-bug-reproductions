#!/usr/bin/env node
// Run a command in an app with that app's Node (.nvmrc, through nvm) and pnpm (packageManager, through corepack).
//
//   node scripts/run.mjs apps/<app> pnpm install
//   node scripts/run.mjs apps/<app> pnpm test:int
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { ROOT } from './lib/shared.mjs'
import { appEnv } from './lib/toolchain.mjs'

const [app, cmd, ...rest] = process.argv.slice(2)
if (!app || !cmd) {
  console.error('usage: node scripts/run.mjs apps/<app> <command...>')
  process.exit(2)
}
const dir = path.resolve(ROOT, app)
const { env, node, pnpm } = appEnv(dir)
console.error(`(${path.relative(ROOT, dir)}: Node ${node}, pnpm ${pnpm})`)
const res = spawnSync(cmd, rest, {
  cwd: dir,
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
process.exit(res.status ?? 1)
