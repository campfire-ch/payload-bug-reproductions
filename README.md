# Versions tab: a locale published before another locale's publish shows "Current Draft" instead of "Currently Published" (localizeStatus)

## The bug

Per-locale draft status (`versions.drafts.localizeStatus: true`), two locales, one localized required field. Save a draft in English, publish German ("Publish in Deutsch"), then publish English ("Publish in English"). Both locales are now published, but the Versions tab in Deutsch has no "Currently Published" row.

Cause, in `@payloadcms/next` `src/views/Version/VersionPillLabel/getVersionLabel.ts` (3.x; moved to `@payloadcms/ui` `src/views/Versions/VersionPillLabel/getVersionLabel.ts` in 4.x): when `version._status` is `published` and `version.publishedLocale !== currentLocale`, it returns "Current Draft" **before** the `version.id === currentlyPublishedVersion.id` check. For Deutsch the Versions view already picked the newest version as `currentlyPublishedVersion` (its `version._status` is `published` in `de`), but that version's `publishedLocale` is `en`, so it gets "Current Draft". The sanity test `after en draft, de publish, en publish, the Versions view data marks de as published` in `repro/int.spec.ts` checks the data side: it runs the view's own query and gets the newest version.

**Expected:** The Versions tab in Deutsch shows "Currently Published" on the version that is live for Deutsch (the newest one), as it does in English.

**Actual:** In English the newest row is "Currently Published" + "English". In Deutsch the same row is "Current Draft" + "English", the older Deutsch publish is "Previously Published", and no row is "Currently Published".

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result                | Types | Integration   | E2E               |
| ----------- | ------------------------------------------------------ | --------------------- | ----- | ------------- | ----------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced**     | ✅ ok | — no bug test | 🐛 reproduced     |
| `3.95.0`    | [`3.95.0`](apps/v3.95.0)                               | **🐛 reproduced**     | ✅ ok | — no bug test | 🐛 reproduced     |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced**     | ✅ ok | — no bug test | 🐛 reproduced     |
| `v4-canary` | [`4.0.0-canary.20261213`](apps/v4.0.0-canary.20261213) | **✅ not reproduced** | ✅ ok | — no bug test | ✅ not reproduced |

<details><summary>Failures</summary>

- `3.94.2` e2e: the Versions tab shows "Currently Published" in every published locale: Error: expect(locator).toContainText(expected) failed
- `3.95.0` e2e: the Versions tab shows "Currently Published" in every published locale: Error: expect(locator).toContainText(expected) failed
- `3.96.0` e2e: the Versions tab shows "Currently Published" in every published locale: Error: expect(locator).toContainText(expected) failed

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
pnpm test:e2e   # repro/e2e.spec.ts
```

Database: MongoDB, no setup needed (MongoDB runs in memory, on a random free port each start). `pnpm dev` and `pnpm test:int` print its address first, as `[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/...`; paste it into MongoDB Compass to look at the data.

### In the admin panel

1. Posts → Create New, locale **English**. Title `en title`. **Save Draft**. Do not publish.
2. Switch the locale to **Deutsch**. Title `de title`. Open the menu next to **Publish changes** and click **Publish in Deutsch**.
3. Switch back to **English**. Menu next to **Publish changes** → **Publish in English**.
4. Open the **Versions** tab in Deutsch, then in English.

English: newest row "Currently Published" + "English". Deutsch: newest row "Current Draft" + "English", no "Currently Published" anywhere.

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

The v4 app keeps its own copy of four files (`repro.localFiles` in its `package.json`):

- `repro/repro.config.ts`: no `experimental.localizeStatus` (removed in 4).
- `repro/collections/Posts.ts`: `versions: { drafts: true }`, since `drafts.localizeStatus` no longer exists. Payload 4 turns per-locale status on itself.
- `repro/publish.ts`: `publishSpecificLocale` no longer exists. Publishing with a locale publishes that locale only.
- `repro/versionsView.ts`: the Versions view's queries without the `snapshot` filter (the view no longer has it, and `snapshot` cannot be queried in 4).

**Why 4.0.0-canary does not reproduce:** `getVersionLabel` still has the same check order there, but Payload 4 no longer writes `publishedLocale` on versions (`payload/src/versions/saveVersion.ts`), so the "published in another locale" branch never runs. The admin flow is also different: "Publish in <locale>" is the main button, and the newest row has no locale pill.

All apps: the REST sanity test posts with `?locale=en`, since `title` is localized and required. The locales have labels (`English`, `Deutsch`) so the pills read as in the report.
