**Title:** Copy to locale throws when a localized named tab has no data in the target locale

## Describe the Bug

An `insights` collection has drafts and a named tab `meta` (label SEO) with `localized: true` and a text field `title`. Locales are `de-CH` (default) and `fr-CH`, with `fallback: false`. Saving the document only in `de-CH`, with `meta.title` set to `SEO title`, leaves that tab empty in `fr-CH`.

Copy to locale from `de-CH` to `fr-CH` (`copyDataFromLocale`, `overrideData: false`) throws `TypeError: Cannot use 'in' operator to search for 'title' in undefined` and does not write the French draft, so the SEO title is never copied. The same function runs for every collection with a localized named tab.

`findByID` of `fr-CH` with `draft: true` returns a document where the key `meta` is present and the value is `undefined`. In `@payloadcms/ui` `copyDataFromLocale` (4.0.0-canary.20261215), the named-tab branch walks a tab whenever `tab.name in toLocaleData`, including when that value is `undefined`. The `title` field then evaluates `'title' in undefined`. The stack is `tabs.map`, then `fields.map`, then that `in` check (`copyDataFromLocale.ts` lines 164, 167, and 128). Array, block, and scalar fields replace a null or undefined value with the source value before they walk children. The named-tab branch does not.

**Expected:** The `fr-CH` draft's `meta.title` is `SEO title`, and the copy does not throw.

**Actual:** The copy throws `TypeError: Cannot use 'in' operator to search for 'title' in undefined`. Afterwards `fr-CH` `meta` is still `undefined`, and `de-CH` `meta.title` is still `SEO title`.

### Evidence

Document before and after the copy, from a one-off probe in `apps/v4.0.0-canary.20261215` that repeated the bug test and wrote `.matrix/evidence.json` (not committed). Reads use `draft: true`. `createdAt` and `updatedAt` are removed. The string `"undefined"` is the JavaScript value `undefined`, which JSON cannot store. `metaKeyPresent: true` means the key is on the object.

```json
{
  "before": {
    "all": {
      "id": "6b213174181cf82a811ade1a",
      "_status": { "de-CH": "draft", "fr-CH": "draft" },
      "metaKeyPresent": true,
      "meta": { "de-CH": { "title": "SEO title" } }
    },
    "de-CH": {
      "id": "6b213174181cf82a811ade1a",
      "_status": "draft",
      "metaKeyPresent": true,
      "meta": { "title": "SEO title" }
    },
    "fr-CH": {
      "id": "6b213174181cf82a811ade1a",
      "_status": "draft",
      "metaKeyPresent": true,
      "meta": "undefined"
    }
  },
  "call": {
    "collectionSlug": "insights",
    "docID": "6b213174181cf82a811ade1a",
    "fromLocale": "de-CH",
    "overrideData": false,
    "toLocale": "fr-CH"
  },
  "error": {
    "name": "TypeError",
    "message": "Cannot use 'in' operator to search for 'title' in undefined"
  },
  "after": {
    "all": {
      "id": "6b213174181cf82a811ade1a",
      "_status": { "de-CH": "draft", "fr-CH": "draft" },
      "metaKeyPresent": true,
      "meta": { "de-CH": { "title": "SEO title" } }
    },
    "fr-CH": {
      "id": "6b213174181cf82a811ade1a",
      "_status": "draft",
      "metaKeyPresent": true,
      "meta": "undefined"
    }
  }
}
```

Failing test `copies a localized named tab into a locale that has no tab data`, from `pnpm test:int` in `apps/v4.0.0-canary.20261215`:

```text
FAIL  repro/int.spec.ts > bug > copies a localized named tab into a locale that has no tab data
TypeError: Cannot use 'in' operator to search for 'title' in undefined
 ❯ node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:128:23
 ❯ map node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:35:10
 ❯ iterateFields node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:167:17
 ❯ map node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:164:22
 ❯ map node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:35:10
 ❯ iterateFields node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:192:3
 ❯ mergeData node_modules/.pnpm/@payloadcms+ui@4.0.0-canary.20261215_@types+react@19.3.3_monaco-editor@0.58.0_payload@4_cbe445439609f240696789615e151901/node_modules/@payloadcms/ui/src/utilities/copyDataFromLocale.ts:312:7
```

CI run of `4d71da9` (the reproduction commit): https://github.com/campfire-ch/payload-bug-reproductions/actions/runs/49539067531. The run is red because the bug test fails in each version.

### Affected versions

Broken in 3.94.2, 3.96.0, and 4.0.0-canary.20261215.

| Version                                                                                                                                                   | Result        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| [3.94.2](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v3.94.2)                               | 🐛 reproduced |
| [3.96.0](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v3.96.0)                               | 🐛 reproduced |
| [4.0.0-canary.20261215](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v4.0.0-canary.20261215) | 🐛 reproduced |

In 4.0.0-canary.20261215 the test builds the request with `createPayloadRequest({ payload, user })`. 3.94.2 and 3.96.0 use `createLocalReq`. The collection and the assertion are the same.

### Minimal setup

```ts
localization: {
  defaultLocale: 'de-CH',
  fallback: false,
  locales: [
    { code: 'de-CH', label: 'German (CH)' },
    { code: 'fr-CH', label: 'French (CH)' },
  ],
}

export const Insights: CollectionConfig = {
  slug: 'insights',
  versions: {
    drafts: true,
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          name: 'meta',
          label: 'SEO',
          localized: true,
          fields: [
            {
              name: 'title',
              type: 'text',
            },
          ],
        },
      ],
    },
  ],
}
```

### Related

- [payloadcms/payload#13374](https://github.com/payloadcms/payload/issues/13374) (closed): copy to locale failed for localized fields inside tabs, fixed in 3.53.0 by [payloadcms/payload#13456](https://github.com/payloadcms/payload/pull/13456). That fix covers block ids. This report is a localized named tab whose target value is `undefined`: the copy throws `TypeError` before it writes.

## Link to the code that reproduces this issue

https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab

Start with [`apps/v4.0.0-canary.20261215`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v4.0.0-canary.20261215): Payload's blank template at that exact version, with the reproduction in `repro/` (same layout as `test/_community`).

## Reproduction Steps

1. `pnpm dev`, open http://localhost:3000/admin/collections/insights/create. Logged in automatically (`dev@payloadcms.com` / `test`). The locale is **German (CH)**.
2. Open the **SEO** tab, set **Title** to `SEO title`, and save. Do not open French (CH).
3. Open the ⋮ menu at the top of the document and choose **Copy to locale**.
4. **Copy from** stays **German (CH)**. Set **Copy to** to **French (CH)**. Leave **Overwrite existing field data** unchecked.
5. Click **Copy**. The copy fails, and the French (CH) SEO title stays empty.

Or run the test (it asserts the expected behaviour, so it fails while the bug is present):

```bash
git clone https://github.com/campfire-ch/payload-bug-reproductions.git && cd payload-bug-reproductions
git switch bug/copy-to-locale-undefined-named-tab
cd apps/v4.0.0-canary.20261215
nvm use && corepack enable && pnpm install
pnpm test:int
```

To run every version: `node scripts/matrix.mjs` from the repository root (needs nvm; installs each app with its own Node and pnpm).

## Which area(s) are affected?

`db: mongodb`
`area: ui`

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

Also tested: 3.94.2 and 3.96.0, each pinned in its own app folder with the same Node version. MongoDB in memory via mongodb-memory-server.
