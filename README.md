# `bulkOperationsSingleTransaction: true`: a failing document rolls back earlier documents of a bulk update

Reported in [payloadcms/payload#18494](https://github.com/payloadcms/payload/issues/18494) (bulk update and delete). This branch covers bulk **update** only, in more versions, and counts the transactions.

## The bug

With `mongooseAdapter({ bulkOperationsSingleTransaction: true })`, every document of a bulk operation should have its own transaction. Bulk update still opens one transaction for the whole operation, and every document joins it. When one document fails, that shared transaction is rolled back, including the documents updated before it.

The tests bulk update three posts, sorted by `title`. A `beforeChange` hook throws for `doc 2`.

**Expected:** `doc 1` and `doc 3` are updated, only `doc 2` is not. Each document has its own transaction (3 begun, 2 committed, 1 rolled back).

**Actual:** `payload.update` resolves and returns `doc 1` and `doc 3` as updated, but `doc 1` is unchanged in the database. 2 transactions are begun: the shared one, rolled back by `doc 2`, and one for `doc 3`. The final commit runs without a transaction ID and does nothing. When no document fails, all three share one transaction.

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result            | Types | Integration   |
| ----------- | ------------------------------------------------------ | ----------------- | ----- | ------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v4-canary` | [`4.0.0-canary.20261215`](apps/v4.0.0-canary.20261215) | **🐛 reproduced** | ✅ ok | 🐛 reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: keeps the documents updated before a failing document: AssertionError: expected [ 'doc 1: original', …(2) ] to deeply equal [ 'doc 1: updated', …(2) ]; rolls back only the transaction of the failing document: AssertionError: expected { begin: 2, commitWithID: 1, …(2) } to deeply equal { begin: 3, commitWithID: 2, …(2) }; updates each document in its own transaction: AssertionError: expected { begin: 1, commitWithID: 1, …(2) } to deeply equal { begin: 3, commitWithID: 3, …(2) }
- `3.96.0` integration: keeps the documents updated before a failing document: AssertionError: expected [ 'doc 1: original', …(2) ] to deeply equal [ 'doc 1: updated', …(2) ]; rolls back only the transaction of the failing document: AssertionError: expected { begin: 2, commitWithID: 1, …(2) } to deeply equal { begin: 3, commitWithID: 2, …(2) }; updates each document in its own transaction: AssertionError: expected { begin: 1, commitWithID: 1, …(2) } to deeply equal { begin: 3, commitWithID: 3, …(2) }
- `4.0.0-canary.20261215` integration: keeps the documents updated before a failing document: AssertionError: expected [ 'doc 1: original', …(2) ] to deeply equal [ 'doc 1: updated', …(2) ]; rolls back only the transaction of the failing document: AssertionError: expected { begin: 2, commitWithID: 1, …(2) } to deeply equal { begin: 3, commitWithID: 2, …(2) }; updates each document in its own transaction: AssertionError: expected { begin: 1, commitWithID: 1, …(2) } to deeply equal { begin: 3, commitWithID: 3, …(2) }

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
```

Database: MongoDB (single-node replica set, so transactions are enabled), no setup needed (MongoDB runs in memory, on a random free port each start). `pnpm dev` and `pnpm test:int` print its address first, as `[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/...`; paste it into MongoDB Compass to look at the data.

### In the admin panel

Three posts are created on start, all with `text` `original`. Saving `doc 2` always fails (`beforeChange` hook).

1. Run `pnpm dev` and open http://localhost:3000/admin/collections/posts.
2. Select all three posts and click **Edit**.
3. In "Select fields to edit", choose **Text**, enter `updated` and click **Save**. The message says "Unable to update 1 out of 3 Posts."
4. Reload the list: two posts are unchanged. `doc 2` failed, and `doc 1` was rolled back with it. Only `doc 3` has `updated`.

Bulk edit processes the newest post first, so the posts are created in reverse order (`doc 1` last).

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

None
