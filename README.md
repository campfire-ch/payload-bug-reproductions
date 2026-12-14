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
      collections/  seed.ts  credentials.ts  helpers/restClient.ts
README.md                  the bug, how to run it, results table
```

Why not the official [reproduction guide](https://github.com/payloadcms/payload/blob/main/.github/reproduction-guide.md) directly: it runs the bug against the monorepo source at a single commit. This repo runs it against the **published packages** of several versions side by side, keeping the guide's file layout, test style and dev credentials (`dev@payloadcms.com` / `test`, logged in automatically) so the files can be moved into `test/_community` when needed.

## Usage with Claude

The `payload-repro` skill (`.claude/skills/payload-repro/SKILL.md`) does the whole flow:

> I have this bug: duplicating a localized document drops the non-default locales. Reproduce it in 3.94.2, v3 latest, v4 beta latest and v4 canary latest.

It creates the branch, scaffolds the apps, writes and checks the reproduction, runs the matrix, writes the README, commits and gives you the branch link.

## Usage by hand

Requires Node 24 and pnpm 10.

```bash
git switch -c bug/my-bug
node scripts/scaffold.mjs 3.94.2 v3-latest v4-beta v4-canary   # add --db mongodb for MongoDB
cd apps/v3.94.2 && pnpm install && pnpm dev                      # write the repro in repro/, check it
cd ../.. && node scripts/sync.mjs apps/v3.94.2                    # copy it to the other versions
node scripts/matrix.mjs --write                                   # run everything, table into README.md
```

Version specs: an exact version (`3.94.2`), a dist-tag (`latest`, `beta`, `canary`) or `<major>-<latest|beta|canary>` (`v3-latest`, `v4-beta`, `v4-canary`). They are resolved against npm when scaffolding, and the exact version becomes the folder name, so the branch keeps meaning the same thing after new releases.

## How results are read

Tests in `describe('sanity')` must pass everywhere. Every other test asserts the correct behaviour, so it fails where the bug is present.

| Result | Meaning |
|---|---|
| 🐛 reproduced | a bug test failed, sanity passed |
| ✅ not reproduced | all bug tests passed |
| ⚠️ setup error | sanity failed or the suite crashed: says nothing about the bug |

## CI

On every push to a branch other than `main`, `.github/workflows/matrix.yml` runs each app in its own job and writes the table to the run summary. E2E tests run when `repro/e2e.spec.ts` was changed from the starter file (or always/never via "Run workflow").

## Databases

- `sqlite` (default): a file in `apps/<app>/.db/`, wiped on every `pnpm dev` / `pnpm test:int`, like `pnpm dev _community` wipes its database.
- `mongodb`: `mongodb-memory-server`, started per command. Set `DATABASE_URL` to use your own server instead.

## Notes

- Date-stamped canaries (`4.0.0-canary.YYYYMMDD`) have no git tag, so their template comes from `main` at scaffold time. The commit is recorded in the app's `package.json` under `repro.template`.
- Payload 4 requires Node 24, and its Local API no longer defaults `overrideAccess` to `true`: pass it explicitly.
