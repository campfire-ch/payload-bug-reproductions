<!--
Follow-up comment for payloadcms/payload#18677 (3.x) / #18678 (4.x), from the payload-bug-report skill.
The bug is already reported there, so this keeps the issue form's sections but drops the title and the areas.
Remove this comment before pasting.
-->

**Reproduction across versions:** https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/localized-row-merge-pairs-by-index

Still broken in [3.94.2](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/localized-row-merge-pairs-by-index/apps/v3.94.2), [3.96.0](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/localized-row-merge-pairs-by-index/apps/v3.96.0) and [4.0.0-canary.20261215](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/localized-row-merge-pairs-by-index/apps/v4.0.0-canary.20261215), on MongoDB. Two cases not in the issues yet: an **inserted** row, and blocks of **different types** swapping places, which makes the publish fail with a `CastError` on MongoDB.

## Describe the Bug

> One cause, two effects. Rows are paired by index, not by `id`. In an **array**, every row has the same fields, so another row's value is saved without an error: wrong data, silently. With **blocks of different types**, the copied value can have the wrong type for the new block (a string in a number field), so MongoDB rejects the write with a `CastError` and the document cannot be published at all.

Setup below. Publish `en`, publish `fr` with the same row ids, then publish `en` only with the rows changed, and read the published `fr`.

**Expected:** Every row keeps its own `fr` values, and a new row has none.

**Actual:**

- Rows A and B swapped: B has `"A FR text"`, A has `"B FR text"`.
- New row inserted before A: the new row gets `"A FR text"`, A gets `null`.
- `numberBlock` moved before `textBlock`: the publish fails and nothing is saved, because the number block gets the text block's French string. The admin panel and the REST response only say "Something went wrong."; the error is in the server log:

```text
CastError: Cast to embedded failed for value "{
  blockType: 'numberBlock',
  value: { en: 1, fr: 'FR text' },
  ...
}" (type Object) at path "blocks" for model "others" because of "CastError"
```

**Cause:** the same index pairing as in the issues, unchanged in 3.96.0 ([L102](https://github.com/payloadcms/payload/blob/v3.96.0/packages/payload/src/utilities/mergeLocalizedData.ts#L102), [L159-L160](https://github.com/payloadcms/payload/blob/v3.96.0/packages/payload/src/utilities/mergeLocalizedData.ts#L159-L160)) and on `main` ([L134](https://github.com/payloadcms/payload/blob/5efb6c3beb2e67c4cc9e6ca251701de606a54fbd/packages/payload/src/utilities/mergeLocalizedData.ts#L134), [L188-L189](https://github.com/payloadcms/payload/blob/5efb6c3beb2e67c4cc9e6ca251701de606a54fbd/packages/payload/src/utilities/mergeLocalizedData.ts#L188-L189)).

**Evidence:** failing tests ([reorder](https://github.com/campfire-ch/payload-bug-reproductions/blob/c36e3fba7b8369b49100868201828ace7b77eb01/apps/v4.0.0-canary.20261215/repro/int.spec.ts#L64-L96), [insert](https://github.com/campfire-ch/payload-bug-reproductions/blob/c36e3fba7b8369b49100868201828ace7b77eb01/apps/v4.0.0-canary.20261215/repro/int.spec.ts#L98-L119), [blocks](https://github.com/campfire-ch/payload-bug-reproductions/blob/c36e3fba7b8369b49100868201828ace7b77eb01/apps/v4.0.0-canary.20261215/repro/int.spec.ts#L121-L156)), [CI run](https://github.com/campfire-ch/payload-bug-reproductions/actions/runs/49576220881).

```ts
{
  slug: 'others',
  versions: { drafts: true }, // 3.x: { drafts: { localizeStatus: true } } and experimental.localizeStatus
  fields: [
    { name: 'array', type: 'array', fields: [{ name: 'text', type: 'text', localized: true }] },
    {
      name: 'blocks',
      type: 'blocks',
      blocks: [
        { slug: 'textBlock', fields: [{ name: 'value', type: 'text', localized: true }] },
        { slug: 'numberBlock', fields: [{ name: 'value', type: 'number', localized: true }] },
      ],
    },
  ],
}
// localization: { locales: ['en', 'fr'], defaultLocale: 'en', fallback: false }
```

**Related:** #18680 matches rows by `id` (and `blockType` for blocks), which should cover these cases; not tested against this branch.

## Link to the code that reproduces this issue

https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/localized-row-merge-pairs-by-index

Start with [`apps/v4.0.0-canary.20261215`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/localized-row-merge-pairs-by-index/apps/v4.0.0-canary.20261215): Payload's blank template at that exact version, with the reproduction in `repro/`.

## Reproduction Steps

`pnpm dev` (you are logged in automatically), then:

1. Open `http://localhost:3000/admin/collections/others/create?locale=fr`, enter a title, add two `array` rows (`A FR text`, `B FR text`) and click **Publish in fr**.
2. Switch the locale to `en` (the rows have no English text). Open row 02's menu, click **Move Up**, then click **Publish in en**.
3. Switch back to `fr`: the admin panel shows `B FR text`, then `A FR text` (correct: the edit view shows the draft).
4. Open `http://localhost:3000/api/others/<id>?locale=fr&depth=0` (the published document): row B's `id` has `A FR text` and row A's `id` has `B FR text`. With `&draft=true` the order is correct.

Blocks of different types (`CastError`):

5. Create a new document in `en` with a **Number Block** (`1`) and a **Text Block** (`EN text`), and click **Publish in en**.
6. Switch to `fr`, enter `2` and `FR text`, and click **Publish in fr**.
7. Switch to `en`, open the Text Block's menu, click **Move Up**, and click **Publish in en**. The admin panel shows "Something went wrong."; the `CastError` is in the `pnpm dev` terminal, and nothing is saved.

Or run the test, which fails while the bug is present:

```bash
git clone https://github.com/campfire-ch/payload-bug-reproductions.git && cd payload-bug-reproductions
git switch bug/localized-row-merge-pairs-by-index
cd apps/v4.0.0-canary.20261215
nvm use && corepack enable && pnpm install
pnpm test:int
```

## Environment Info

```text
Binaries:
  Node: 24.24.0
  npm: 11.21.3
  Yarn: N/A
  pnpm: 10.28.0
Relevant Packages:
  payload: 4.0.0-canary.20261215
  next: 16.5.0
  @payloadcms/db-mongodb: 4.0.0-canary.20261215
  @payloadcms/graphql: 4.0.0-canary.20261215
  @payloadcms/next/utilities: 4.0.0-canary.20261215
  @payloadcms/plugin-mcp: 4.0.0-canary.20261215
  @payloadcms/richtext-lexical: 4.0.0-canary.20261215
  @payloadcms/translations: 4.0.0-canary.20261215
  @payloadcms/ui/shared: 4.0.0-canary.20261215
  react: 19.3.1
  react-dom: 19.3.1
Operating System:
  Platform: darwin
  Arch: arm64
  Version: Darwin Kernel Version 25.6.0: Mon Oct 12 00:41:41 PDT 2026; root:xnu-12377.161.15.701.48~2/RELEASE_ARM64_T6050
  Available memory (MB): 49152
  Available CPU cores: 18
```

Also tested: 3.94.2 and 3.96.0, same Node version, MongoDB in memory.
