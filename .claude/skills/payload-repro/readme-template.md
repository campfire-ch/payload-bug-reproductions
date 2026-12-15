# {{TITLE}}

{{ISSUE_LINE}}

## The bug

{{DESCRIPTION}}

**Expected:** {{EXPECTED}}

**Actual:** {{ACTUAL}}

## Results

<!-- matrix:start -->
<!-- matrix:end -->

## Run it

Each folder in `apps/` is Payload's own `templates/blank` pinned to one exact version, with the reproduction in `repro/` (the same layout as `test/_community` in the Payload repo). Each app pins its Node version in `.nvmrc` and its pnpm version in `package.json` (`packageManager`).

```bash
cd apps/{{MAIN_APP}}
nvm use && corepack enable   # Node and pnpm versions of this app
pnpm install
pnpm dev        # http://localhost:3000/admin, logged in automatically, fresh database on every start
pnpm test:int   # repro/int.spec.ts
pnpm test:e2e   # repro/e2e.spec.ts
```

Database: {{DB}}, no setup needed (MongoDB runs in memory, on a random free port each start). `pnpm dev` and `pnpm test:int` print its address first, as `[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/...`; paste it into MongoDB Compass to look at the data.

### In the admin panel

{{MANUAL_STEPS}}

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

{{VERSION_DIFFERENCES}}
