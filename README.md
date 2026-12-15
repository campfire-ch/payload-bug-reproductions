# Jobs runner keeps running and deletes a job that was cancelled or marked failed while a task was running

## The bug

A workflow `reproWorkflow` runs task `step1`, then task `step2`, on queue `repro`, with `jobs.deleteJobOnComplete: true` (and `jobs.runHooks: true` in 3.x). `step1` blocks until the test releases it. While it is blocked, the test writes to the job's `payload-jobs` row from outside the runner:

- **Case A:** `payload.jobs.cancelByID({ id })`.
- **Case B:** `payload.update({ collection: 'payload-jobs', id, data: { hasError: true, error: { message: 'marked failed by another process' } } })`. `processingToken`, `processingUntil` and `completedAt` are not touched: the runner keeps its lease.

Then the test releases `step1`, awaits `payload.jobs.run({ queue: 'repro' })` and reads the row back.

The runner writes task progress with `getUpdateJobFunction`. In 3.94.2 it updates by `id` only. In 4.x (main) it updates `where id = job.id AND processingToken = job.processingToken AND processingUntil > now + safetyBuffer`, which catches a cancel (cancel clears `processingUntil`) but not a failure written by another process: the `where` does not include `hasError` or `error.cancelled`.

**Expected:** `step2` does not run, the row still exists, and it keeps the outside write (Case A: `error.cancelled: true`; Case B: `hasError: true`, `error.message: "marked failed by another process"`).

**Actual:** 3.94.2: in both cases `step2` runs and the row is deleted as a successfully completed job. 4.x main: Case A is fixed (row kept, `step2` does not run); Case B still runs `step2` and deletes the row.

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result            | Types | Integration   |
| ----------- | ------------------------------------------------------ | ----------------- | ----- | ------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v4-canary` | [`4.0.0-canary.20261215`](apps/v4.0.0-canary.20261215) | **🐛 reproduced** | ✅ ok | 🐛 reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: Case A: keeps a job cancelled while step1 runs (step2 does not run, row is not deleted): AssertionError: expected 1 to be +0 // Object.is equality; Case B: keeps a job that another process marked failed while step1 runs (step2 does not run): AssertionError: expected 1 to be +0 // Object.is equality
- `4.0.0-canary.20261215` integration: Case B: keeps a job that another process marked failed while step1 runs (step2 does not run): AssertionError: expected 1 to be +0 // Object.is equality

</details>
<!-- matrix:end -->

## Run it

Each folder in `apps/` is Payload's own `templates/blank` pinned to one exact version, with the reproduction in `repro/` (the same layout as `test/_community` in the Payload repo). Each app pins its Node version in `.nvmrc` and its pnpm version in `package.json` (`packageManager`).

```bash
cd apps/v4.0.0-canary.20261215
nvm use && corepack enable   # Node and pnpm versions of this app
pnpm install
pnpm dev        # http://localhost:3000/admin, logged in automatically, fresh database on every start
pnpm test:int   # repro/int.spec.ts
pnpm test:e2e   # repro/e2e.spec.ts
```

Database: MongoDB, no setup needed (MongoDB runs in memory, on a random free port each start). `pnpm dev` and `pnpm test:int` print its address first, as `[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/...`; paste it into MongoDB Compass to look at the data.

### In the admin panel

Not visible in the admin panel: run `pnpm test:int`. Each bug test prints what it read back (`[Case A cancel] observed:` / `[Case B failed elsewhere] observed:`).

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

- `jobs.runHooks` was removed in 4.x, so `apps/v4.0.0-canary.20261215/repro/repro.config.ts` is the same config without it (listed in `repro.localFiles`).
- `4.0.0-canary.20261215` is the canary published from payload `main` at `c3ed5e1` (the scaffold fetched the blank template from that commit).
