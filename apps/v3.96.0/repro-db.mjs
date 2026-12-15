// Starts the command with a fresh database, like `pnpm dev _community` in the Payload monorepo
// (which wipes the test database on every start).
//   node repro-db.mjs <name> -- <command...>
// The database adapter is fixed when the app is scaffolded (see "repro.db" in package.json).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const DB =
  JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).repro?.db ??
  'sqlite'

const sep = process.argv.indexOf('--')
const name = process.argv[2]
const command = process.argv.slice(sep + 1).join(' ')
if (sep < 0 || !name || !command) {
  console.error('usage: node repro-db.mjs <name> -- <command...>')
  process.exit(2)
}

const env = { ...process.env }
const log = (msg) => console.log(`[repro-db] ${msg}`)
const hidePassword = (url) => url.replace(/\/\/([^:/@]+):[^@]*@/, '//$1:***@')
let stop = async () => {}

if (DB === 'sqlite') {
  const dir = path.resolve('.db')
  fs.mkdirSync(dir, { recursive: true })
  for (const f of fs.readdirSync(dir)) if (f.startsWith(`${name}.db`)) fs.rmSync(path.join(dir, f))
  env.DATABASE_URL = `file:./.db/${name}.db`
  log(`SQLite (wiped on start): ${env.DATABASE_URL}`)
} else if (DB === 'mongodb') {
  if (process.env.DATABASE_URL) {
    env.DATABASE_URL = process.env.DATABASE_URL // bring your own (e.g. a CI service)
    log(`MongoDB from DATABASE_URL (not wiped): ${hidePassword(env.DATABASE_URL)}`)
  } else {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server')
    const server = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    env.DATABASE_URL = server.getUri(`payload-${name}`)
    // random free port on every start; paste the URL into MongoDB Compass to look at the data
    log(`MongoDB (in memory, wiped on start): ${env.DATABASE_URL}`)
    stop = async ({ signalled }) => {
      // Ctrl+C reaches mongod too (same process group), so it may already be shutting down. Wait for
      // it (at most 2s), or server.stop() tries to connect to it and warns "ECONNREFUSED".
      if (signalled) {
        const running = server.servers
          .map((s) => s.instanceInfo?.instance.mongodProcess)
          .filter((p) => p && p.exitCode === null && p.signalCode === null)
        const exited = running.map((p) => new Promise((resolve) => p.once('exit', resolve)))
        await Promise.race([Promise.all(exited), new Promise((r) => setTimeout(r, 2000))])
      }
      await server.stop()
    }
  }
} else {
  console.error(`Unsupported repro.db "${DB}"`)
  process.exit(2)
}

const child = spawn(command, { env, shell: true, stdio: 'inherit' })
let signalled = false
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    signalled = true
    child.kill(sig)
  })
child.on('exit', async (code, signal) => {
  await stop({ signalled })
  process.exit(code ?? (signal ? 1 : 0))
})
