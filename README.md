# Copy to locale throws when a localized named tab is missing in the target locale

## The bug

An `insights` collection has drafts and one named tab, `meta` (label SEO), with `localized: true` and a `title` text field. Locales are `de-CH` (default) and `fr-CH`, `fallback: false`. Create a document in `de-CH` with `meta.title` set to `SEO title`, and never save `fr-CH`.

Copy to locale (`copyDataFromLocale`, `overrideData: false`) from `de-CH` to `fr-CH` throws before it writes anything:

`TypeError: Cannot use 'in' operator to search for 'title' in undefined`

`findByID` of `fr-CH` with `draft: true` returns the tab as `undefined`, but the key `meta` is still present. The named-tab branch treats “key present” as “value is an object” and walks `meta`’s fields. The `title` field then evaluates `'title' in undefined`. Array, block, and scalar fields already replace a null or undefined value with the source value; this branch does not, so the SEO title is never copied.

The same shape on any other collection (a localized named tab whose target locale was never saved) hits the same function.

**Expected:** Copying from `de-CH` to `fr-CH` writes `meta.title` `SEO title` on the `fr-CH` draft and does not throw.

**Actual:** In 3.94.2, 3.96.0, and 4.0.0-canary.20261215 the call throws `TypeError: Cannot use 'in' operator to search for 'title' in undefined` and `fr-CH` is unchanged.

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result            | Types | Integration   |
| ----------- | ------------------------------------------------------ | ----------------- | ----- | ------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v4-canary` | [`4.0.0-canary.20261215`](apps/v4.0.0-canary.20261215) | **🐛 reproduced** | ✅ ok | 🐛 reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: copies a localized named tab into a locale that has no tab data: TypeError: Cannot use 'in' operator to search for 'title' in undefined
- `3.96.0` integration: copies a localized named tab into a locale that has no tab data: TypeError: Cannot use 'in' operator to search for 'title' in undefined
- `4.0.0-canary.20261215` integration: copies a localized named tab into a locale that has no tab data: TypeError: Cannot use 'in' operator to search for 'title' in undefined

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
pnpm test:e2e   # repro/e2e.spec.ts
```

Database: MongoDB, no setup needed (MongoDB runs in memory, on a random free port each start). `pnpm dev` and `pnpm test:int` print its address first, as `[repro-db] MongoDB (in memory, wiped on start): mongodb://127.0.0.1:<port>/...`; paste it into MongoDB Compass to look at the data.

### In the admin panel

1. `pnpm dev`, open http://localhost:3000/admin/collections/insights/create. The locale is **German (CH)**.
2. Open the **SEO** tab, set **Title** to `SEO title`, and save. Do not switch to French or save again.
3. Open the ⋮ menu at the top of the document and choose **Copy to locale**.
4. **Copy from** stays **German (CH)**. Set **Copy to** to **French (CH)**. Leave **Overwrite existing field data** unchecked.
5. Click **Copy**. The action fails with an error toast, and French (CH) still has no SEO title.

The same steps fail in `apps/v3.94.2` and `apps/v3.96.0`.

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

Payload 4 replaced `createLocalReq` with `createPayloadRequest`. `apps/v4.0.0-canary.20261215/repro/int.spec.ts` is listed in that app's `repro.localFiles` and builds the request with `createPayloadRequest({ payload, user })`. The collection, the locales, and the assertion are the same as in 3.94.2 and 3.96.0.
