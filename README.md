# Payload bug reproductions

Reproduce one Payload bug in several Payload versions at once, on its own branch, so the Payload team can open one link and see where the bug is and isn't present.

`main` only holds the tooling. Each bug lives on a `bug/*` branch with one app per version:

```
apps/
  v3.94.2/                 Payload's templates/blank at tag v3.94.2, pinned to payload 3.94.2
  v3.96.0/
  v4.0.0-beta.14/
  v4.0.0-canary.20261213/
    repro/                 same layout as test/_community in the Payload repo
      repro.config.ts      the bug's config, shared by every version
      int.spec.ts          Vitest: Local API + REST, like test/_community/int.spec.ts
      e2e.spec.ts          Playwright: admin panel, like test/_community/e2e.spec.ts
      config.ts            this version's blank-template config + DB adapter, auto-login, seed
                           (moved from src/payload.config.ts; @payload-config points here, the homepage included)
      collections/  seed.ts  credentials.ts  helpers/restClient.ts
README.md                  the bug, how to run it, results table
```

Why not the official [reproduction guide](https://github.com/payloadcms/payload/blob/main/.github/reproduction-guide.md) directly: it runs the bug against the monorepo source at a single commit. This repo runs it against the **published packages** of several versions side by side, keeping the guide's file layout, test style and dev credentials (`dev@payloadcms.com` / `test`, logged in automatically) so the files can be moved into `test/_community` when needed.

## Usage with Claude

The `payload-repro` skill (`.claude/skills/payload-repro/SKILL.md`) does the whole flow:

> I have this bug: duplicating a localized document drops the non-default locales. Reproduce it in 3.94.2, v3 latest, v4 beta latest and v4 canary latest.

It creates the branch, scaffolds the apps, writes and checks the reproduction, runs the matrix, writes the README, commits and gives you the branch link.

Then, on that branch, the `payload-bug-report` skill (`.claude/skills/payload-bug-report/SKILL.md`) writes the GitHub issue:

> Create a bug report.

It follows the fields of Payload's issue form ("Functionality Bug (v3)": description, reproduction link, reproduction steps, affected areas, `payload info`), with the branch link, how to run it, the version results (one version or a matrix) and evidence captured from the run: documents from the database, failing test output, the CI run. It writes `BUG_REPORT.md` on the branch (template: `.claude/skills/payload-bug-report/report-template.md`) and gives you the text ready to paste.

## Formatting

Same style as Payload (the options of its `oxfmt.config.ts`), in `.prettierrc.json`, so editors with the Prettier extension format files the same way on save. Generated files are listed in `.prettierignore`. Nothing to install: format before every commit with the Prettier version the editor extension bundles:

```bash
npx --yes prettier@3.7.4 --write .
```

This repository is public: reproductions use made-up content, and nothing from private projects, ticket systems or internal systems is committed.

## Usage by hand

Requires [nvm](https://github.com/nvm-sh/nvm) and Node 22+ to run the scripts. Each app picks its own Node and pnpm (see "Node and pnpm" below).

```bash
git switch -c bug/my-bug
node scripts/scaffold.mjs 3.94.2 v3-latest v4-beta v4-canary   # MongoDB by default; --db sqlite for SQLite
cd apps/v3.94.2 && nvm use && pnpm install && pnpm dev           # write the repro in repro/, check it
cd ../.. && node scripts/sync.mjs apps/v3.94.2                    # copy it to the other versions (except each app's repro.localFiles)
node scripts/matrix.mjs --write                                   # run everything, table into README.md
node scripts/run.mjs apps/v4.0.0-beta.14 pnpm dev                 # any command in an app, with its Node and pnpm
```

Version specs: an exact version (`3.94.2`), a dist-tag (`latest`, `beta`, `canary`) or `<major>-<latest|beta|canary>` (`v3-latest`, `v4-beta`, `v4-canary`). They are resolved against npm when scaffolding, and the exact version becomes the folder name, so the branch keeps meaning the same thing after new releases.

## How results are read

Tests in `describe('sanity')` must pass everywhere. Every other test asserts the correct behaviour, so it fails where the bug is present.

| Result            | Meaning                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 🐛 reproduced     | a bug test failed, sanity passed                                                                                             |
| ✅ not reproduced | all bug tests passed                                                                                                         |
| ⚠️ setup error    | type errors (`tsc --noEmit`, after `payload generate:types`), sanity failed or the suite crashed: says nothing about the bug |

## CI

On every push to a branch other than `main`, `.github/workflows/matrix.yml` runs each app in its own job and writes the table to the run summary. As in Payload's CI, a failing test makes its job red: a version that reproduces the bug (🐛) or has a setup error (⚠️) shows a red job, a version where the bug is fixed (✅) a green one. The table in the summary tells 🐛 and ⚠️ apart. E2E tests run when `repro/e2e.spec.ts` was changed from the starter file (or always/never via "Run workflow").

## Databases

- `mongodb` (default, like Payload's own test suite): an in-memory MongoDB (`mongodb-memory-server`) started fresh for every `pnpm dev` / `pnpm test:int`, like `pnpm dev _community` starts with an empty database. Nothing to install: the MongoDB binary is downloaded once and cached. It runs on a random free port each start; the first line of output is its address (`[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/payload-dev?replicaSet=testset`), ready to paste into MongoDB Compass. Set `DATABASE_URL` to use your own server instead.
- `sqlite` (`--db sqlite`): a file in `apps/<app>/.db/`, wiped on every start.
- Postgres is not supported yet.

## Node and pnpm

When scaffolding, each app gets the toolchain its Payload version asks for in its template's `engines`:

- `apps/<app>/.nvmrc`: an exact Node version. By default the newest Node 24 release, the oldest major Payload 4 supports, so every version runs on the same Node and Node isn't a difference between them. `--node 22` (or an exact version) overrides it.
- `"packageManager": "pnpm@<version>"` in the app's `package.json`, used by corepack.

`scripts/matrix.mjs` switches automatically: it takes the app's Node from nvm (installing it if needed) and runs `pnpm` through that Node's corepack. By hand, run `nvm use` in the app folder; with `corepack enable` once, `pnpm` then follows `packageManager`. CI reads the same two files.

## Notes

- Date-stamped canaries (`4.0.0-canary.YYYYMMDD`) have no git tag, so their template comes from `main` at scaffold time. The commit is recorded in the app's `package.json` under `repro.template`.
- Payload 4 requires Node 24.22.3+ (3.x also runs on 22), and its Local API no longer defaults `overrideAccess` to `true`: pass it explicitly.
