---
name: payload-repro
description: Reproduce a Payload CMS bug in several Payload versions at once (e.g. "reproduce this in 3.94.2, v3 latest, v4 beta and v4 canary") on a new git branch of this repo, with one minimal app per version, tests, a results table and CI. Use whenever the user describes a Payload bug and wants a reproduction, a version matrix, or a branch to send to the Payload team.
---

# Reproduce a Payload bug across versions

This repo keeps `main` clean: it only holds the tooling. Every bug gets its own branch with one app per version in `apps/v<exact-version>/`. Each app is Payload's own `templates/blank` at the matching git tag, pinned to the exact published version, with the reproduction in `repro/`, laid out like `test/_community` in the Payload monorepo (see `.github/reproduction-guide.md` upstream).

Tools (run from the repo root):

- `node scripts/scaffold.mjs [--db mongodb|sqlite] [--node <major>] [--from apps/<app>] <spec...>` creates the apps. Each app pins its Node (`.nvmrc`) and pnpm (`packageManager`). Specs: exact (`3.94.2`), dist-tag (`latest`, `beta`, `canary`), or `<major>-<latest|beta|canary>` (`v3-latest`, `v4-beta`, `v4-canary`).
- `node scripts/run.mjs apps/<app> <command...>` runs a command in an app with that app's Node and pnpm. Use it for every command inside an app instead of `cd apps/<app> && pnpm ...`.
- `node scripts/sync.mjs apps/<from>` copies the shared repro files to every other app. `config.ts` and `payload-types.ts` stay per version, and so do the files a target app lists in its `package.json` under `repro.localFiles`.
- `node scripts/matrix.mjs [--e2e | --e2e-auto] [--write] [apps/<app>...]` installs, regenerates `payload-types.ts`, type-checks (`tsc --noEmit`), runs the tests and prints the result per version. It switches to each app's Node through nvm and runs pnpm through corepack by itself. `--write` puts the table in README.md.

## Test convention (the matrix depends on it)

- `describe('sanity')` tests must pass in every version. Never put the bug there, never delete them.
- Every other test asserts the **correct** behaviour, so it **fails where the bug is present**. This is how Payload writes regression tests, so a maintainer can reuse the test for the fix.
- Matrix results: 🐛 reproduced (a bug test failed), ✅ not reproduced (bug tests passed), ⚠️ setup error (type errors, sanity failed or the suite crashed: this proves nothing about the bug). Like Payload's CI, `matrix.mjs` exits 1 and the CI job is red for 🐛 and ⚠️; read the table, not the job colour, to tell them apart.

## Steps

### 1. Understand the request

Get from the user's message: what the bug is (expected vs actual), the versions, and anything that decides the setup: database (default mongodb, like Payload's test suite; use `--db sqlite` only when the bug is about SQLite or the user asks; Postgres is not supported yet, say so), admin UI vs API (decides e2e vs int test), and an issue number if there is one.

If no versions are named, use `v3-latest v4-beta v4-canary` and say so. If the bug is unclear enough that you cannot write a test, ask one question before scaffolding.

### 2. Branch

```bash
git switch main && git pull --ff-only   # skip pull if there is no remote
git status --porcelain                   # must be empty
git switch -c bug/<short-kebab-summary>  # or bug/<issue-number>-<summary>
```

Never commit reproduction work to `main`.

### 3. Scaffold

```bash
node scripts/scaffold.mjs <specs...>
```

Tell the user what each spec resolved to (e.g. `v4-canary -> 4.0.0-canary.20261213`). Canaries change daily, so the exact version is what goes in the README.

### 4. Write the reproduction in ONE app first

Pick the reference app: the version the user says is broken, otherwise the oldest one. `node scripts/run.mjs apps/<ref> pnpm install`.

Edit only `repro/`:

- `repro/repro.config.ts`: the bug's config. Add collections in `repro/collections/`, globals, localization, plugins or hooks through `applyRepro`. Keep `Posts` only if it is useful.
- `repro/int.spec.ts`: add tests to `describe('bug')`, replacing the `it.todo`. Use the Local API (`payload`) or the REST client (`restClient.GET/POST/PATCH/DELETE('/posts?depth=0')`, already logged in as the dev user).
- `repro/e2e.spec.ts`: only for admin panel bugs. Replace the `test.skip` in `describe('bug')`. The dev user is logged in automatically.
- Do not edit `repro/config.ts` unless the bug needs something `applyRepro` cannot do. Do not edit `src/`.

Rules, from Payload's reproduction guide and from experience:

- **This repository is public.** Nothing sensitive goes into a commit: no names or emails (only the dev user `dev@payloadcms.com`), no company, client or team names, no IDs or links from private systems (ticket systems, Linear, Slack, internal hosts), no tokens, secrets or connection strings, no local paths with user names (`/Users/<name>/...` → `apps/<app>/...`), no code or data copied from the user's own project. Reproductions use made-up, generic content (`EN text`, `FR text`; see "Generic names"). Check `git diff --cached` for this before every commit.
- Minimal: the fewest collections and fields that still show the bug. Not a copy of the user's project.
- Generic names: nothing from the user's domain. Readers take every name as a hint, so `insights`, an `SEO` tab or a `meta.title` field makes them think about SEO plugins or a meta feature when the bug is about named tabs. Put the bug in the template's `posts` collection whenever one collection is enough (keep its `title` field for the sanity tests; drop fields the bug does not need). Name everything after its type or role: tab `tab`, group `group`, array `array`, block `textBlock`, field `text`, relationship `relatedPost`; a second collection is `categories` or `others`. Values say what they are: `EN text`, `FR text`. Locales are `en` (default) plus `fr`, `de` or `es`, unless the bug depends on the codes (region codes like `de-CH`, a non-default default locale): then keep only that part. Use a domain name only when the bug is in a feature with that name (e.g. the SEO plugin).
- Always pass `overrideAccess` explicitly in Local API calls. Payload 4 no longer defaults it to `true`.
- One bug per branch. Name tests after the expected behaviour: `it('keeps the locale when duplicating a document')`.
- Prefer an int test. Add an e2e test when the bug is only visible in the admin panel.
- Type-correct code: the repro must pass `tsc --noEmit` in every version (see step 5). Use literal types where Payload expects them, e.g. `blockType: 'content' as const` in block data. No `@ts-ignore`, `@ts-expect-error` or `as any` to silence an error, except for an option that only exists in some versions (then use a version-specific file, step 6).

### 5. Prove it fails for the right reason

```bash
node scripts/run.mjs apps/<ref> pnpm generate:types   # payload-types.ts must match repro.config.ts
node scripts/run.mjs apps/<ref> pnpm exec tsc --noEmit  # must print nothing
node scripts/run.mjs apps/<ref> pnpm test:int           # and/or: ... pnpm generate:importmap, then ... pnpm test:e2e
```

Fix every TypeScript error before going on, in `repro/` and anywhere else `tsc` reports one. Payload ignores unknown config keys at runtime, so an option that no longer exists in a version (e.g. a removed `experimental` flag) only shows up as a type error: a test can pass while testing the wrong setup.

The bug test must fail, and its failure message must show the symptom the user described (not a typo, a missing field or a type error). Sanity tests must pass. If you cannot make it fail, iterate. If it still does not reproduce, stop and tell the user what you tried. Never weaken the assertion to get a failure.

### 6. Copy to all versions and run the matrix

```bash
node scripts/sync.mjs apps/<ref>
node scripts/matrix.mjs --write            # add --e2e if you wrote an e2e bug test
```

For each ⚠️ setup error, read the failure (the "Types" column and the details list show type errors). It is usually an API difference between versions (v3 vs v4). Fix it in that app's files with the smallest change and record it under "Version differences" in the README. When the fix is in a shared file (`repro.config.ts`, `collections/*`, a spec), add that file to the app's `package.json` under `"repro": { "localFiles": ["repro.config.ts"] }` so the next sync does not overwrite it, and make the same bug-related change in it by hand whenever you change the reference copy.

Known Payload 3 → 4 differences:

- `overrideAccess` no longer defaults to `true` in the Local API.
- Per-locale draft status is automatic in 4: `experimental.localizeStatus` and `versions.drafts.localizeStatus` do not exist. Payload sets `localizeStatus` itself when localization is configured and the collection has a localized field. In 3.x both flags are needed. Rerun the matrix for that app until no version has a setup error. If a version cannot run the reproduction at all (e.g. the feature does not exist there), say so in the README instead of hiding it.

### 7. README

Copy `.claude/skills/payload-repro/readme-template.md` to `README.md` (replace the tooling README on this branch) and fill every `{{...}}`:

- `TITLE`: the bug in one line. `ISSUE_LINE`: link to the issue, or remove the line.
- `DESCRIPTION`, `EXPECTED`, `ACTUAL`: short, factual.
- `MAIN_APP`: the app a maintainer should open first (the newest version that reproduces).
- `MANUAL_STEPS`: numbered clicks in the admin panel to see the bug by hand, if it can be seen there; otherwise "Run `pnpm test:int`".
- `DB`, `VERSION_DIFFERENCES` ("None" if none).

Then `node scripts/matrix.mjs --write --no-install` to put the results table in.

### 8. Commit and share

Commit everything except ignored files. Each app's `pnpm-lock.yaml` must be committed (it pins Next, React and every transitive dependency):

```bash
npx --yes prettier@3.7.4 --write .            # format first: same Prettier as the editor, .prettierrc.json
git add -A && git commit -m "repro: <summary>"
git push -u origin HEAD        # only if a remote exists; ask before the first push of the session
git switch main
```

The push runs `.github/workflows/matrix.yml`, which reruns every version in CI and writes the table to the run summary.

Give the user:

1. The branch URL: `https://github.com/<owner>/<repo>/tree/<branch>` (from `git remote get-url origin`).
2. The result in one line, e.g. "Broken in 3.94.2 and 3.96.0, fixed in 4.0.0-beta.14 and canary".
3. That they can say "create a bug report": the payload-bug-report skill writes the ready-to-paste GitHub issue with evidence.

## Adding a version later

```bash
node scripts/scaffold.mjs --from apps/<existing> <spec>
node scripts/matrix.mjs --write apps/v<new-version>
```

Then rerun the full matrix with `--write --no-install` so the table lists every version.
