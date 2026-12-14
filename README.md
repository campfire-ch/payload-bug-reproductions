# Publishing one locale of a new draft leaves a snapshot version, so the admin shows "Changed" (`publishSpecificLocale`)

Follow-up to the Payload team's answer that `versions.drafts.localizeStatus` fixes this: checked in 3.96.0 with and without it, and in the latest v4 canary.

## The bug

A collection with `versions: { drafts: true }` (no autosave), one localized `title`, locales `en`/`es`, `fallback: false`. Create a post in `en`, **Save Draft**, then **Publish in en** from the chevron next to **Publish changes** (`update` with `publishSpecificLocale: 'en'`).

Payload 3 writes a third version, `snapshot: true, latest: true`, whose row `updatedAt` is later than the published document but whose inner `version.updatedAt` is still the create time. `findByID({ draft: true })` returns that snapshot, the edit view takes its `updatedAt` as the published time, and the count of draft versions newer than it (`unpublishedVersionCount`) is 1. So the status reads **Changed** and the publish button stays enabled.

The app has two identical collections so both setups run side by side:

- `posts`: `versions: { drafts: true }`, as in the original report.
- `localized-status-posts`: `versions: { drafts: { localizeStatus: true } }` plus `experimental.localizeStatus: true`, as the Payload team suggested. (The experimental flag alone does not change `posts`: Payload sets its `localizeStatus` to `false`.)

Each version's tests call what its own admin buttons send (`repro/publish.ts`): in 3.x, **Publish changes** adds `publishAllLocales: true` when localizeStatus is on, and **Publish in en** sends `publishSpecificLocale: 'en'`. In 4.x **Publish in en** is a plain publish with `locale: 'en'` and **Publish all locales** sends `publishAllLocales: true`.

Results:

- **3.96.0, localizeStatus off:** reproduced. Snapshot written, `findByID({ draft: true })` returns `_status: 'draft'`, `unpublishedVersionCount` 1, admin shows **Changed**.
- **3.96.0, localizeStatus on:** still reproduced. The snapshot is written the same way (its `en` status is `published` now, so the draft view says `published`), but its stale `updatedAt` still makes the first draft version count as newer: `unpublishedVersionCount` 1, admin shows **Changed** after reload.
- **4.0.0-canary.20261213** (localizeStatus always on): not reproduced. No snapshot version, count 0, admin shows **Published**.
- Publishing all locales leaves nothing unpublished in every case (control tests).

**Expected:** After **Publish in en** and a reload, status **Published**, publish button disabled, `unpublishedVersionCount` 0.

**Actual:** In 3.96.0, with or without `localizeStatus`: status **Changed — Revert to published**, publish button enabled, `unpublishedVersionCount` 1, from a leftover `snapshot: true` version. Fixed in 4.0.0-canary.20261213.

## Results

<!-- matrix:start -->

_Run on 2026-12-14, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result                | Types | Integration       | E2E               |
| ----------- | ------------------------------------------------------ | --------------------- | ----- | ----------------- | ----------------- |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced**     | ✅ ok | 🐛 reproduced     | 🐛 reproduced     |
| `v4-canary` | [`4.0.0-canary.20261213`](apps/v4.0.0-canary.20261213) | **✅ not reproduced** | ✅ ok | ✅ not reproduced | ✅ not reproduced |

<details><summary>Failures</summary>

- `3.96.0` integration: posts: publishing one locale of a new draft leaves no unpublished version: AssertionError: expected { draftStatus: 'draft', …(2) } to deeply equal { draftStatus: 'published', …(2) }; localized-status-posts: publishing one locale of a new draft leaves no unpublished version: AssertionError: expected { draftStatus: 'published', …(2) } to deeply equal { draftStatus: 'published', …(2) }
- `3.96.0` e2e: posts: after "Publish in en" and a reload the document shows as published: Error: expect(locator).toHaveText(expected) failed; localized-status-posts: after "Publish in en" and a reload the document shows as published: Error: expect(locator).toHaveText(expected) failed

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
pnpm test:e2e   # repro/e2e.spec.ts (set PORT if 3000 is taken)
```

Database: MongoDB, no setup needed (MongoDB runs in memory).

### In the admin panel

1. `pnpm dev`, open http://localhost:3000/admin/collections/localized-status-posts/create (or `posts`), locale `en`.
2. Title `Hello`, **Save Draft**. Do not edit again.
3. Open the chevron next to **Publish changes**, click **Publish in en**.
4. Reload. Status: **Changed — Revert to published**, publish button enabled.

In `apps/v4.0.0-canary.20261213` the same steps (there **Publish in en** is the main button) end with status **Published**.

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/publish.ts`      | The Local API calls the admin's publish buttons make in that version.                                                 |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

The v4 app keeps its own copy of three files (`repro.localFiles` in its `package.json`):

- `repro/repro.config.ts`: no `experimental.localizeStatus` (removed in 4).
- `repro/collections/LocalizedStatusPosts.ts`: `versions: { drafts: true }`, since `drafts.localizeStatus` no longer exists. Payload 4 turns it on for both collections, so they behave the same there.
- `repro/publish.ts`: `publishSpecificLocale` no longer exists. **Publish in en** is `update({ locale: 'en', data: { _status: 'published' } })`, **Publish all locales** adds `publishAllLocales: true`.

Both apps: the REST sanity test posts with `?locale=en`, since a REST create without a locale fails with `Cast to Embedded failed ... at path "title"` once `title` is localized in 3.x (not part of this bug).
