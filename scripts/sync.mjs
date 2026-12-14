#!/usr/bin/env node
// Copy the shared repro files (repro.config.ts, int.spec.ts, e2e.spec.ts, collections/*, ...) from one app
// to every other app (or to the apps given). config.ts and payload-types.ts stay per version.
//
//   node scripts/sync.mjs apps/<from> [apps/<to>...]
import path from 'node:path'

import { ROOT, copyShared, listApps } from './lib/shared.mjs'

const [fromArg, ...toArgs] = process.argv.slice(2)
if (!fromArg) {
  console.error('usage: node scripts/sync.mjs apps/<from> [apps/<to>...]')
  process.exit(2)
}
const from = path.resolve(ROOT, fromArg)
const targets = toArgs.length ? toArgs.map((t) => path.resolve(ROOT, t)) : listApps().map((a) => a.dir).filter((d) => d !== from)

for (const to of targets) {
  const files = copyShared(from, to)
  console.log(`${path.relative(ROOT, from)} -> ${path.relative(ROOT, to)}: ${files.length} files`)
}
