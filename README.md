# "Publish in {locale}" changes the published content of every other locale through a shared (non-localized) layout

Follow-up to the `publishAllLocales` validation report (branch `bug/publish-all-locales-skips-validation`).

## The bug

Status is localized per locale. A page has a localized required `title` and a **non-localized** `layout` blocks field: the structure is shared, so every locale has the same blocks. Each block has a localized, `required` `text`.

1. The page is published in `en` and `fr`.
2. The French editor adds or removes a block and saves a draft. Both locales become `draft` in the latest version and the live page does not change. That part is fine.
3. They click **Publish in French** (`publishSpecificLocale: 'fr'`).

The live English page changes too, without validation and without a warning:

- **Block removed:** the block disappears from the published English page.
- **Block added:** the published English page gets a block whose required `text` is empty.
- **Version history:** the newest version ("current draft") has the same layout as the published one, so comparing it with the version before it does not show the removed block. The removal is only visible two versions back. That version also has `_status.en: "draft"` while English is live with that content.

**Expected:** "Publish in French" validates the shared fields for every published locale and fails with a validation error if one of them would become invalid. A change to a shared field that affects other published locales should at least be shown to the editor before publishing. The published English page does not change without that.

**Actual:** The publish succeeds. English loses the removed block or gets an empty required block. Same in 3.96.0 and 4.0.0-canary.20261213.

## Results

<!-- matrix:start -->

_Run on 2026-12-14, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result            | Types | Integration   |
| ----------- | ------------------------------------------------------ | ----------------- | ----- | ------------- |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v4-canary` | [`4.0.0-canary.20261213`](apps/v4.0.0-canary.20261213) | **🐛 reproduced** | ✅ ok | 🐛 reproduced |

<details><summary>Failures</summary>

- `3.96.0` integration: "Publish in French" does not publish an English page with an empty required field: AssertionError: published English page: [{"text":"EN 1"},{"text":null}]: expected [ { blockType: 'content', …(2) } ] to deeply equal []
- `4.0.0-canary.20261213` integration: "Publish in French" does not publish an English page with an empty required field: AssertionError: published English page: [{"text":"EN 1"},{"text":null}]: expected [ { blockType: 'content', …(2) } ] to deeply equal []

</details>
<!-- matrix:end -->

## Run it

Each folder in `apps/` is Payload's own `templates/blank` pinned to one exact version, with the reproduction in `repro/` (the same layout as `test/_community` in the Payload repo). Each app pins its Node version in `.nvmrc` and its pnpm version in `package.json` (`packageManager`).

```bash
cd apps/v4.0.0-canary.20261213
nvm use && corepack enable   # Node and pnpm versions of this app
pnpm install
pnpm dev        # http://localhost:3000/admin, logged in automatically, fresh database on every start
pnpm test:int   # repro/int.spec.ts
```

Database: MongoDB, no setup needed (MongoDB runs in memory).

### In the admin panel

1. `pnpm dev`, open http://localhost:3000/admin/collections/posts/create (English).
2. Title "English page", two **Content** blocks with text "EN A" and "EN B", **Publish changes**.
3. Switch to French: title "Page française", block texts "FR A" and "FR B", publish French.
4. Still in French, remove the second block, **Save draft**.
5. Use **Publish in French** from the publish menu. No warning.
6. Switch to English: block "EN B" is gone from the published page (`GET /api/posts/<id>?locale=en`).
7. Open **Versions**: the newest entry looks like a status change only; the removal shows two versions back.

Adding a block in step 4 (filled in French only) gives the other case: the published English page gets a block with an empty, required text.

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

- `4.0.0-canary.20261213`: per-locale draft status is automatic in Payload 4. `experimental.localizeStatus` and `versions.drafts.localizeStatus` do not exist there (Payload sets `localizeStatus` itself because the collection has localized fields), so this app has its own `repro/repro.config.ts` and `repro/collections/Posts.ts` without them, listed under `repro.localFiles` in its `package.json`. Payload ignores unknown config keys at runtime, so the earlier version passed the tests but failed `tsc`.
- 3.96.0 writes extra version rows when publishing one locale (`snapshot: true`, `publishedLocale`); 4.0.0-canary.20261213 does not. The published content and the version history symptom are the same.
