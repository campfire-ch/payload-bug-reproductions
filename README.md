# `bulkOperationsSingleTransaction: true`: bulk delete runs all documents at once in one shared transaction (3.x)

Same cause as described in [payloadcms/payload#16075](https://github.com/payloadcms/payload/issues/16075). Open fix for 3.x: [payloadcms/payload#20261](https://github.com/payloadcms/payload/pull/20261).

## The bug

With `mongooseAdapter({ bulkOperationsSingleTransaction: true })`, bulk delete should process one document after the other, each in its own transaction. In 3.x, `collections/operations/delete.ts` starts every delete at once with `docs.map(async ...)`; the `for` loop after it only awaits the promises that are already running. The deletes overlap and share the transaction of the first document.

The tests call `payload.delete` with `disableTransaction: true`, so there is no transaction around the whole operation, only the ones per document. A `beforeDelete` hook waits 30ms and counts how many hooks run at the same time.

**Expected:** deleting four posts runs one `beforeDelete` hook at a time and begins 4 transactions. When one document fails, only that document is kept.

**Actual:** 4 hooks run at the same time and 1 transaction is begun. When the first document fails, its rollback also restores the other documents, although `payload.delete` returned them as deleted.

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result                | Types | Integration       |
| ----------- | ------------------------------------------------------ | --------------------- | ----- | ----------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced**     | ✅ ok | 🐛 reproduced     |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced**     | ✅ ok | 🐛 reproduced     |
| `v4-canary` | [`4.0.0-canary.20261215`](apps/v4.0.0-canary.20261215) | **✅ not reproduced** | ✅ ok | ✅ not reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: deletes one document at a time: AssertionError: expected 4 to be 1 // Object.is equality; deletes each document in its own transaction: AssertionError: expected 1 to be 4 // Object.is equality; keeps the other documents deleted when one document fails: AssertionError: expected { …(3) } to deeply equal { …(3) }
- `3.96.0` integration: deletes one document at a time: AssertionError: expected 4 to be 1 // Object.is equality; deletes each document in its own transaction: AssertionError: expected 1 to be 4 // Object.is equality; keeps the other documents deleted when one document fails: AssertionError: expected { …(3) } to deeply equal { …(3) }

</details>
<!-- matrix:end -->

## Run it

Each folder in `apps/` is Payload's own `templates/blank` pinned to one exact version, with the reproduction in `repro/` (the same layout as `test/_community` in the Payload repo). Each app pins its Node version in `.nvmrc` and its pnpm version in `package.json` (`packageManager`).

```bash
cd apps/v3.96.0
nvm use && corepack enable   # Node and pnpm versions of this app
pnpm install
pnpm dev        # http://localhost:3000/admin, logged in automatically, fresh database on every start
pnpm test:int   # repro/int.spec.ts
```

Database: MongoDB (single-node replica set, so transactions are enabled), no setup needed (MongoDB runs in memory, on a random free port each start). `pnpm dev` and `pnpm test:int` print its address first, as `[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/...`; paste it into MongoDB Compass to look at the data.

### In the admin panel

Not visible there: the admin panel does not set `disableTransaction`. Run `pnpm test:int`.

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts`.

## Version differences

None in the reproduction. `delete.js` is identical in 3.94.2 and 3.96.0. In 4.0.0-canary.20261215 bulk delete was rewritten and awaits each document inside the loop.
