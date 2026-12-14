<!-- Bug report for Payload's issue form "Functionality Bug (v3)": paste each "##" section into its field. -->

**Title:** "Publish in {locale}" changes the published content of all other locales through a non-localized blocks field, without validating them

## Describe the Bug

Status is localized per locale. A collection has a **non-localized** `layout` blocks field, so every locale shares the same structure, and each block has a localized, `required` text field. When a French editor adds or removes a block, saves a draft and clicks **Publish in French**, the live English page changes as well. English is not validated, and the editor gets no warning.

"Publish in French" reads as "only French changes". In practice it publishes the shared layout for every locale. Making `layout` localized would avoid this, but then the locales can no longer be kept in the same structure, which is why the field is shared.

Saving the draft behaves as expected: both locales become `draft` in the latest version and the live page does not change. The problem starts with the single-locale publish.

**Expected:** "Publish in French" validates the non-localized fields against every published locale and fails with a validation error if another locale would become invalid (here: a block with an empty required `text.en`). When the change to a shared field also changes other published locales (a block added or removed), the editor is told before publishing.

**Actual:** The publish succeeds without an error or warning, in both cases:

- **Block removed:** the published English `layout` loses the block (`["EN A", "EN B"]` → `["EN A"]`).
- **Block added (French text only):** the published English `layout` gets a block with no `text.en` (`["EN 1", null]`), although `text` is `required`.

The version history then hides the removal: the newest version ("current draft") has the same layout as the published one, so the comparison with the version before it shows no removed block, only the status change. That newest version also has `_status.en: "draft"` while English is live with that content.

### Evidence

**Block removed:** the document read with `locale: 'all'`, captured in `3.96.0` (`4.0.0-canary.20261213` gives the same published and draft data). Trimmed to `_status` and `layout[].text`.

Published in both locales, two blocks:

```json
{
  "_status": { "en": "published", "fr": "published" },
  "layout": [
    { "en": "EN A", "fr": "FR A" },
    { "en": "EN B", "fr": "FR B" }
  ]
}
```

After the French editor removes block B and saves a draft (`locale: 'fr', draft: true`), the live page is unchanged, and the latest draft has both locales in `draft`:

```json
{
  "published": {
    "_status": { "en": "published", "fr": "published" },
    "layout": [
      { "en": "EN A", "fr": "FR A" },
      { "en": "EN B", "fr": "FR B" }
    ]
  },
  "latestDraft": {
    "_status": { "en": "draft", "fr": "draft" },
    "layout": [{ "en": "EN A", "fr": "FR A" }]
  }
}
```

After "Publish in French":

```ts
await payload.update({
  collection: 'posts',
  id,
  locale: 'fr',
  publishSpecificLocale: 'fr',
  data: {
    _status: 'published',
    title: 'Page française',
    layout: [{ blockType: 'content', id: blockA, text: 'FR A' }],
  },
  overrideAccess: true,
})
// resolves, no error
```

```json
{
  "published": {
    "_status": { "en": "published", "fr": "published" },
    "layout": [{ "en": "EN A", "fr": "FR A" }]
  },
  "latestDraft": {
    "_status": { "en": "draft", "fr": "published" },
    "layout": [{ "en": "EN A", "fr": "FR A" }]
  }
}
```

Block B is gone from the published English page.

**Version history:** `findVersions` for the document, newest first, in `4.0.0-canary.20261213`, trimmed to `latest`, `_status` and `layout[].text`. The removal is only visible between rows 2 and 3:

```json
[
  {
    "latest": true,
    "_status": { "en": "draft", "fr": "published" },
    "layout": [{ "en": "EN A", "fr": "FR A" }]
  },
  { "_status": { "en": "draft", "fr": "draft" }, "layout": [{ "en": "EN A", "fr": "FR A" }] },
  {
    "_status": { "en": "published", "fr": "published" },
    "layout": [
      { "en": "EN A", "fr": "FR A" },
      { "en": "EN B", "fr": "FR B" }
    ]
  },
  {
    "_status": { "en": "published", "fr": "draft" },
    "layout": [{ "en": "EN A" }, { "en": "EN B" }]
  }
]
```

3.96.0 writes two more rows with `snapshot: true` / `publishedLocale: "fr"` but shows the same pattern.

<!-- screenshot: Versions list and the "current draft" comparison after removing a block and clicking "Publish in French" -->

**Failing tests** (`repro/int.spec.ts`, same output in both versions):

```text
"Publish in French" fails validation when the shared layout leaves English with an empty required field
AssertionError: the publish succeeded; published English page: ["EN 1",null]: expected null to be an instance of Error

"Publish in French" does not remove a block from the published English page
AssertionError: published English page: expected [ 'EN 1' ] to deeply equal [ 'EN 1', 'EN 2' ]
```

CI run on the branch, both versions reproduce: https://github.com/campfire-ch/payload-bug-reproductions/actions/runs/49299758665

### Affected versions

Broken in every version tested, including the latest v4 canary.

| Version                                                                                                                                                           | Result        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| [`3.96.0`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout/apps/v3.96.0)                               | 🐛 reproduced |
| [`4.0.0-canary.20261213`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout/apps/v4.0.0-canary.20261213) | 🐛 reproduced |

3.96.0 needs `experimental.localizeStatus` and `versions.drafts.localizeStatus`. In 4.0 per-locale status is automatic, so those flags are left out there.

### Minimal setup

```ts
// 4.0.0-canary.20261213 (3.96.0 adds experimental.localizeStatus: true and versions.drafts.localizeStatus: true)
localization: {
  locales: ['en', 'fr'],
  defaultLocale: 'en',
  fallback: false,
},
collections: [
  {
    slug: 'posts',
    versions: { drafts: true },
    fields: [
      { name: 'title', type: 'text', localized: true, required: true },
      {
        name: 'layout',
        type: 'blocks', // not localized: every locale has the same blocks
        blocks: [
          {
            slug: 'content',
            fields: [{ name: 'text', type: 'text', localized: true, required: true }],
          },
        ],
      },
    ],
  },
],
```

Related: [`publishAllLocales` publishes locales without validating their fields](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-all-locales-skips-validation). There, publishing every locale validates only the current one, and 4.0 fixes it with the new validate operation. This report is the single-locale publish, where a shared field changes the other locales, and it still happens in 4.0.

## Link to the code that reproduces this issue

https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout

Start with [`apps/v4.0.0-canary.20261213`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout/apps/v4.0.0-canary.20261213): Payload's blank template at that exact version, with the reproduction in `repro/` (same layout as `test/_community`).

## Reproduction Steps

1. `pnpm dev`, open http://localhost:3000/admin/collections/posts/create in English (logged in automatically as `dev@payloadcms.com`).
2. Title "English page", add two **Content** blocks with text "EN A" and "EN B", click **Publish changes**.
3. Switch the locale to French. Title "Page française", block texts "FR A" and "FR B", publish French.
4. Still in French, remove the second block and click **Save draft**. The live page is unchanged, both locales show as draft.
5. Open the publish menu and click **Publish in French**. No warning.
6. Switch to English: block "EN B" is gone from the published page. `GET /api/posts/<id>?locale=en` shows one block.
7. Open **Versions** and compare the newest version ("current draft") with the previous one: the removal does not show.

For the validation case, add a block in step 4 instead and fill its text in French only. After step 5 the published English page has a block with an empty, required text.

Or run the test (it asserts the expected behaviour, so it fails while the bug is present):

```bash
git clone https://github.com/campfire-ch/payload-bug-reproductions.git && cd payload-bug-reproductions
git switch bug/publish-one-locale-changes-shared-layout
cd apps/v4.0.0-canary.20261213
nvm use && corepack enable && pnpm install
pnpm test:int
```

To run every version: `node scripts/matrix.mjs` from the repository root (needs nvm; installs each app with its own Node and pnpm).

## Which area(s) are affected?

`area: core`
`area: ui`
`db: mongodb`

## Environment Info

```text
Binaries:
  Node: 24.24.0
  npm: 11.21.3
  Yarn: N/A
  pnpm: 10.28.0
Relevant Packages:
  payload: 4.0.0-canary.20261213
  next: 16.5.0
  @payloadcms/db-mongodb: 4.0.0-canary.20261213
  @payloadcms/graphql: 4.0.0-canary.20261213
  @payloadcms/next/utilities: 4.0.0-canary.20261213
  @payloadcms/plugin-mcp: 4.0.0-canary.20261213
  @payloadcms/richtext-lexical: 4.0.0-canary.20261213
  @payloadcms/translations: 4.0.0-canary.20261213
  @payloadcms/ui/shared: 4.0.0-canary.20261213
  react: 19.3.1
  react-dom: 19.3.1
Operating System:
  Platform: darwin
  Arch: arm64
  Version: Darwin Kernel Version 25.6.0: Mon Oct 12 00:41:41 PDT 2026; root:xnu-12377.161.15.701.48~2/RELEASE_ARM64_T6050
  Available memory (MB): 49152
  Available CPU cores: 18
```

Also tested: `3.96.0`, pinned in its own app folder with the same Node version. Database: MongoDB in memory via mongodb-memory-server.
