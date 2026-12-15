# Publishing one locale pairs array and block rows by index, so a reordered or inserted row gets another row's locales (or Mongo throws a CastError)

Upstream: [#18677](https://github.com/payloadcms/payload/issues/18677) (3.x), [#18678](https://github.com/payloadcms/payload/issues/18678) (4.x), fix proposed in [#18680](https://github.com/payloadcms/payload/pull/18680).

## The bug

Collection `others` has drafts with per-locale status (`localizeStatus`), locales `en` and `fr`, a non-localized `array` whose rows have a localized `text`, and non-localized `blocks` with a `textBlock` (localized `value: text`) and a `numberBlock` (localized `value: number`).

When one locale is published (`payload.update({ locale: 'en', data: { ..., _status: 'published' } })`), Payload merges the incoming rows onto the stored document with `mergeLocalizedData` to keep the other locales. For a non-localized array or blocks field it pairs each incoming row with the stored row **at the same index** (`existingValue[index]`), not with the stored row that has the same `id`. So after a row is moved, inserted or removed, the other locales of one row are copied onto another row. For blocks, the stored row can be of another block type, and the copied values do not fit the new block's schema.

Steps in each test: publish `en`, publish `fr` with the same row ids, then publish `en` again with the rows moved (or a new row inserted first), and read the published `fr` document.

> One cause, two effects. Rows are paired by index, not by `id`. In an **array**, every row has the same fields, so another row's value is saved without an error: wrong data, silently. With **blocks of different types**, the copied value can have the wrong type for the new block (a string in a number field), so MongoDB rejects the write with a `CastError` and the document cannot be published at all.

**Expected:** Rows are paired by `id`: every row keeps its own `fr` values, and a new row has no `fr` value.

**Actual:**

- Reordered array rows: row B now has row A's `fr` text, and row A has row B's.
- Row inserted first: the new row gets row A's `fr` text, and row A loses its own.
- Blocks of different types swapped: the publish fails with `CastError: Cast to embedded failed ... at path "blocks"` and nothing is saved. The admin panel and the REST response only say "Something went wrong."; the `CastError` is printed only in the terminal running `pnpm dev`.

## Results

<!-- matrix:start -->

_Run on 2026-12-15, database: mongodb, Node 24.24.0. Tests assert the correct behaviour, so a failing test means the bug is present._

| Asked for   | Version                                                | Result            | Types | Integration   |
| ----------- | ------------------------------------------------------ | ----------------- | ----- | ------------- |
| `3.94.2`    | [`3.94.2`](apps/v3.94.2)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v3-latest` | [`3.96.0`](apps/v3.96.0)                               | **🐛 reproduced** | ✅ ok | 🐛 reproduced |
| `v4-canary` | [`4.0.0-canary.20261215`](apps/v4.0.0-canary.20261215) | **🐛 reproduced** | ✅ ok | 🐛 reproduced |

<details><summary>Failures</summary>

- `3.94.2` integration: keeps each array row its own locales when publishing one locale with reordered rows: AssertionError: expected [ { …(2) }, { …(2) } ] to deeply equal [ { …(2) }, { …(2) } ]; keeps each array row its own locales when publishing one locale with an inserted row: AssertionError: expected [ 'A FR text', null ] to deeply equal [ null, 'A FR text' ]; publishes one locale when blocks of different types change places: CastError: Cast to embedded failed for value "{
- `3.96.0` integration: keeps each array row its own locales when publishing one locale with reordered rows: AssertionError: expected [ { …(2) }, { …(2) } ] to deeply equal [ { …(2) }, { …(2) } ]; keeps each array row its own locales when publishing one locale with an inserted row: AssertionError: expected [ 'A FR text', null ] to deeply equal [ null, 'A FR text' ]; publishes one locale when blocks of different types change places: CastError: Cast to embedded failed for value "{
- `4.0.0-canary.20261215` integration: keeps each array row its own locales when publishing one locale with reordered rows: AssertionError: expected [ { …(2) }, { …(2) } ] to deeply equal [ { …(2) }, { …(2) } ]; keeps each array row its own locales when publishing one locale with an inserted row: AssertionError: expected [ 'A FR text', null ] to deeply equal [ null, 'A FR text' ]; publishes one locale when blocks of different types change places: CastError: Cast to embedded failed for value "{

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

### By hand

The array case is not visible in the admin panel: only the published document is wrong, and the edit view shows the draft. To look at the stored data, connect MongoDB Compass to the address `pnpm dev` prints first (add `?directConnection=true`): `others` holds the published document, `_others_versions` the drafts.

1. Open `http://localhost:3000/admin/collections/others/create?locale=fr`, enter a title, add two `array` rows (`A FR text`, `B FR text`) and click **Publish in fr**.
2. Switch the locale to `en` (the rows have no English text). Open row 02's menu, click **Move Up**, then click **Publish in en**.
3. Switch back to `fr`: the admin panel shows `B FR text`, then `A FR text` (correct: the edit view shows the draft).
4. Open `http://localhost:3000/api/others/<id>?locale=fr&depth=0` (the published document): row B's `id` has `A FR text` and row A's `id` has `B FR text`. With `&draft=true` the order is correct.

Blocks of different types (`CastError`):

5. Create a new document in `en` with a **Number Block** (`1`) and a **Text Block** (`EN text`), and click **Publish in en**.
6. Switch to `fr`, enter `2` and `FR text`, and click **Publish in fr**.
7. Switch to `en`, open the Text Block's menu, click **Move Up**, and click **Publish in en**. The admin panel shows "Something went wrong."; the `CastError` is in the `pnpm dev` terminal, and nothing is saved.

## Files

| File                    | What it is                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `repro/repro.config.ts` | The bug's config (collections, fields, hooks...). Same in every version.                                              |
| `repro/int.spec.ts`     | `bug` tests assert the correct behaviour, so they fail where the bug is present. `sanity` tests must pass everywhere. |
| `repro/e2e.spec.ts`     | Admin panel tests, same convention.                                                                                   |
| `repro/config.ts`       | The blank template's config for that version, with the DB adapter, auto-login and seed added.                         |

To move it into `test/_community` of the Payload repo: copy `repro/collections/*` and the contents of `repro.config.ts` into `test/_community/config.ts`, and the `bug` tests into `test/_community/int.spec.ts` / `e2e.spec.ts`.

## Version differences

- 3.x: per-locale status needs `experimental.localizeStatus` and `versions.drafts.localizeStatus` (in `apps/v3.*/repro/repro.config.ts`). Payload 4 turns it on by itself, so `apps/v4.0.0-canary.20261215/repro/repro.config.ts` has neither (listed in its `package.json` under `repro.localFiles`).
- The bug is in a separate `others` collection, so the template's `posts` collection (used by the sanity tests) has no per-locale status. In 3.x, creating a `posts` document over REST failed with `_status: Cast to Embedded failed for value "draft"` once `localizeStatus` was on for it. That is a separate issue and not part of this reproduction.
- Lockfiles were created on 2026-12-15 with `--config.minimum-release-age=120`: `@babel/core@7.29.20` was published minutes earlier with a dependency (`@babel/helpers@^7.29.20`) that was not on the registry yet. The committed lockfiles pin `7.29.19`.
