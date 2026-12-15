# Copy to locale throws when a localized named tab is missing in the target locale

## The bug

The `posts` collection has drafts and one localized named tab, `tab`, with a text field `text`. Locales are `en` (default) and `fr`, `fallback: false`. Create a post in `en` with `tab.text` set to `EN text`, and never save `fr`.

Copy to locale (`copyDataFromLocale`, `overrideData: false`) from `en` to `fr` throws before it writes anything:

`TypeError: Cannot use 'in' operator to search for 'text' in undefined`

`findByID` of `fr` with `draft: true` returns the tab as `undefined`, but the key `tab` is still present. The named-tab branch treats “key present” as “value is an object” and walks the tab's fields. The `text` field then evaluates `'text' in undefined`. Array, block, and scalar fields already replace a null or undefined value with the source value; this branch does not, so nothing is copied.

**Expected:** Copying from `en` to `fr` writes `tab.text` `EN text` on the `fr` draft and does not throw.

**Actual:** In 3.94.2, 3.96.0, and 4.0.0-canary.20261215 the call throws `TypeError: Cannot use 'in' operator to search for 'text' in undefined` and `fr` is unchanged.

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result            | Types | Integration   |
| ----------- | ------------------------------------------------------ | ----------------- | ----- | ------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `3.96.0`    | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v4-canary` | [`4.0.0-canary.20261215`](apps/v4.0.0-canary.20261215) | **🐛 reproduced** | ✅ ok | 🐛 reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: copies a localized named tab into a locale that has no tab data: TypeError: Cannot use 'in' operator to search for 'text' in undefined
- `3.96.0` integration: copies a localized named tab into a locale that has no tab data: TypeError: Cannot use 'in' operator to search for 'text' in undefined
- `4.0.0-canary.20261215` integration: copies a localized named tab into a locale that has no tab data: TypeError: Cannot use 'in' operator to search for 'text' in undefined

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

1. `pnpm dev`, open http://localhost:3000/admin/collections/posts/create. The locale is **en**.
2. Open the **Tab** tab, set **Text** to `EN text`, and click **Save Draft**. Do not switch to `fr` or save again.
3. Open the ⋮ menu at the top of the document and choose **Copy to locale**.
4. **Copy from** stays **en**. Set **Copy to** to **fr**. Leave **Overwrite existing field data** unchecked.
5. Click **Copy**. An error toast shows `Cannot use 'in' operator to search for 'text' in undefined`, and `fr` still has no text in the tab.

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

Payload 4 replaced `createLocalReq` with `createPayloadRequest`. `apps/v4.0.0-canary.20261215/repro/int.spec.ts` is listed in that app's `repro.localFiles` and builds the request with `createPayloadRequest({ payload, user })`. The collection, the locales and the assertion are the same as in 3.94.2 and 3.96.0.
