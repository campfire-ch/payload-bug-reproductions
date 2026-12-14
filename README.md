# "Publish in French" publishes an invalid English page through a shared (non-localized) layout

Follow-up to the `publishAllLocales` validation report (branch `bug/publish-all-locales-skips-validation`).

## The bug

With `experimental.localizeStatus` and `versions.drafts.localizeStatus`, a page has a localized required `title` and a **non-localized** `layout` blocks field. Each block has a localized, `required` `text`. The layout is shared by every locale, so a change made while editing French also changes the published English page.

1. The page is published in `en` and `fr` with one block (`text: { en: 'EN 1', fr: 'FR 1' }`).
2. The French editor adds a second block and fills its text in French only (`FR 2`).
3. They click **Publish in French** (`publishSpecificLocale: 'fr'`).

Editors read "Publish in French" as "only French changes". The shared layout changes the English page as well, and only French is validated, so the English page goes live with a block whose required `text` is empty.

**Expected:** The publish is rejected (or at least the editor is warned) as long as the shared layout would leave another published locale invalid. The published English page keeps only valid blocks.

**Actual:** The publish succeeds. The published English page now has `layout: [{ text: "EN 1" }, { text: null }]`: a second block with an empty required field. No warning, no validation error. Same in 3.96.0 and 4.0.0-canary.20261213.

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
2. Title "English page", add a **Content** block with text "EN 1", **Publish changes**.
3. Switch to French: title "Page française", block text "FR 1", publish French.
4. Still in French, add a second **Content** block with text "FR 2". Use **Publish in French** from the publish menu.
5. Switch to English: the published page has a second block with an empty, required text. `GET /api/posts/<id>?locale=en` shows it.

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
