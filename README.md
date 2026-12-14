# `publishAllLocales` publishes locales without validating their fields (`localizeStatus`)

Reported to Payload; maintainer answer: fixed in v4 by the new validate operation, no backport planned for 3.x.

## The bug

With `experimental.localizeStatus` and `versions.drafts.localizeStatus` on, and `localization.defaultLocalePublishOption` unset (default `'all'`), the main **Publish changes** button sends `PATCH /api/posts/:id?locale=en&publishAllLocales=true` with `{ "_status": "published" }`. Every locale is set to `published`, but only the current locale's fields are validated. A French locale with an empty `required` title goes live.

Setup: one `posts` collection, localized `title` (`required`) and `body`, locales `en`/`fr`, `fallback: false`. An English draft with content, a French draft with empty title and body.

Two observations beyond the original report:

- `locale: 'all'` + `_status: 'published'` is **not** the same operation: it validates every locale and throws `Title (fr): This field is required.` (kept as a passing control test).
- A REST create without `?locale=` returns a 500 (`Cast to Embedded failed ... at path "title"`) with this config in 3.x. Not part of this bug; the sanity test passes `?locale=en`.

**Expected:** The publish is rejected, or French stays `draft`. Publishing French on its own would fail `required`.

**Actual:** In 3.x the update succeeds: `_status` is `{ en: "published", fr: "published" }` while `title.fr` is `""`. In 4.0 (beta and canary) the update throws `The following field is invalid: Title` and both locales stay `draft`.

## Results

<!-- matrix:start -->
_Run on 2026-12-14, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for | Version | Result | Integration |
|---|---|---|---|
| `3.94.2` | [`3.94.2`](apps/v3.94.2) | **🐛 reproduced** | 🐛 reproduced |
| `3.95.0` | [`3.95.0`](apps/v3.95.0) | **🐛 reproduced** | 🐛 reproduced |
| `v3-latest` | [`3.96.0`](apps/v3.96.0) | **🐛 reproduced** | 🐛 reproduced |
| `v4-beta` | [`4.0.0-beta.14`](apps/v4.0.0-beta.14) | **✅ not reproduced** | ✅ not reproduced |
| `v4-canary` | [`4.0.0-canary.20261213`](apps/v4.0.0-canary.20261213) | **✅ not reproduced** | ✅ not reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: does not publish a locale whose required title is empty (Local API, publishAllLocales: true): AssertionError: fr was published with title "" (required): expected 'published' not to be 'published' // Object.is equality; does not publish a locale whose required title is empty (REST, default admin Publish button): AssertionError: fr was published with title "" (required): expected 'published' not to be 'published' // Object.is equality
- `3.95.0` integration: does not publish a locale whose required title is empty (Local API, publishAllLocales: true): AssertionError: fr was published with title "" (required): expected 'published' not to be 'published' // Object.is equality; does not publish a locale whose required title is empty (REST, default admin Publish button): AssertionError: fr was published with title "" (required): expected 'published' not to be 'published' // Object.is equality
- `3.96.0` integration: does not publish a locale whose required title is empty (Local API, publishAllLocales: true): AssertionError: fr was published with title "" (required): expected 'published' not to be 'published' // Object.is equality; does not publish a locale whose required title is empty (REST, default admin Publish button): AssertionError: fr was published with title "" (required): expected 'published' not to be 'published' // Object.is equality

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

Database: MongoDB, no setup needed (MongoDB runs in memory).

### In the admin panel

1. `pnpm dev`, open http://localhost:3000/admin/collections/posts/create (locale English).
2. Title "English title", body "English body", **Save draft**.
3. Switch the locale to French, leave title and body empty, **Save draft**.
4. Switch back to English and click the main **Publish changes** button (not the submenu).
5. Switch to French: the document is published with an empty required title. `GET /api/posts/<id>?locale=all&draft=true` shows `_status: { en: "published", fr: "published" }`, `title.fr: ""`.

For comparison, "Publish in English" in the submenu (`publishSpecificLocale=en`) publishes English only and French stays `draft`.

## Files

| File | What it is |
|---|---|
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version. |
| `repro/int.spec.ts` | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts` | Admin panel tests, same convention. |
| `repro/config.ts` | The blank template's config for that version, with the DB adapter, auto-login and seed added. |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

None in the reproduction files. In v4 the publish button defaults to the current locale (publish all locales is in the dropdown), and `publishAllLocales: true` validates every locale.
