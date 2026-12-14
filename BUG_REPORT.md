<!--
Bug report for Payload's GitHub issue form "Functionality Bug (v3)"
(https://github.com/payloadcms/payload/issues/new?template=1.bug_report_v3.yml).
Each "##" section below is one field of that form, in the same order: paste each one into its field.
Written by the payload-bug-report skill. Remove this comment before pasting.
-->

**Title:** "Publish in {locale}" publishes other locales with empty required fields when a shared (non-localized) blocks field changes

## Describe the Bug

Status is localized per locale. A collection has a **non-localized** `layout` blocks field, and each block has a localized, `required` text field. The layout is shared, so when a French editor adds a block and clicks **Publish in French**, the new block also lands on the published English page. Only French is validated, so the English page goes live with a block whose required field is empty. Editors read "Publish in French" as "only French changes" and get no warning.

**Expected:** The publish is rejected, or the editor is at least warned, when the change to the shared field would leave another published locale invalid. The published English page keeps only valid blocks.

**Actual:** The publish succeeds without an error. The published English `layout` gets a second block with no `text.en` (`text` is `{ "fr": "FR 2" }`), although `text` is `required`. `_status.en` stays `"published"`.

### Evidence

Published document (`findByID`, `locale: 'all'`, `draft: false`) before and after "Publish in French". Captured in `4.0.0-canary.20261213`, identical in `3.96.0`. Trimmed to `layout[].text`; `_status` (`{ "en": "published", "fr": "published" }`) and `title` are the same before and after.

The action:

```ts
await payload.update({
  collection: 'posts',
  id,
  locale: 'fr',
  publishSpecificLocale: 'fr',
  data: {
    _status: 'published',
    title: 'Page française',
    layout: [
      { blockType: 'content', id: blockId, text: 'FR 1' },
      { blockType: 'content', text: 'FR 2' },
    ],
  },
  overrideAccess: true,
})
// resolves, no ValidationError
```

Before (published `layout`):

```json
[
  {
    "text": {
      "en": "EN 1",
      "fr": "FR 1"
    }
  }
]
```

After (published `layout`; the second block has no `en` text):

```json
[
  {
    "text": {
      "en": "EN 1",
      "fr": "FR 1"
    }
  },
  {
    "text": {
      "fr": "FR 2"
    }
  }
]
```

Failing test in the reproduction (`repro/int.spec.ts`, same in both versions):

```text
"Publish in French" does not publish an English page with an empty required field
AssertionError: published English page: [{"text":"EN 1"},{"text":null}]: expected [ { blockType: 'content', …(2) } ] to deeply equal []
```

CI run on the branch, both versions reproduce: https://github.com/campfire-ch/payload-bug-reproductions/actions/runs/49285805617

### Affected versions

Broken in every version tested, including the latest v4 canary.

| Version                                                                                                                                                           | Result        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| [`3.96.0`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout/apps/v3.96.0)                               | 🐛 reproduced |
| [`4.0.0-canary.20261213`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout/apps/v4.0.0-canary.20261213) | 🐛 reproduced |

3.96.0 sets `experimental.localizeStatus` and `versions.drafts.localizeStatus`. In 4.0 per-locale status is automatic, so those flags are left out there.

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
        type: 'blocks', // not localized: shared by every locale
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

Related: [`publishAllLocales` publishes locales without validating their fields](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-all-locales-skips-validation). In that bug, publishing every locale validates only the current one. That one is fixed in 4.0. This report is the single-locale case, through a shared field, and it is not fixed.

## Link to the code that reproduces this issue

https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout

Start with [`apps/v4.0.0-canary.20261213`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/publish-one-locale-changes-shared-layout/apps/v4.0.0-canary.20261213): Payload's blank template at that exact version, with the reproduction in `repro/` (same layout as `test/_community`).

## Reproduction Steps

1. `pnpm dev`, open http://localhost:3000/admin/collections/posts/create in English (logged in automatically as `dev@payloadcms.com`).
2. Title "English page", add a **Content** block with text "EN 1", click **Publish changes**.
3. Switch the locale to French. Title "Page française", block text "FR 1", publish French.
4. Still in French, add a second **Content** block with text "FR 2".
5. Open the publish menu and click **Publish in French**. The publish succeeds without a warning.
6. Switch to English: the published page now has a second block with an empty, required text. `GET /api/posts/<id>?locale=en` shows it.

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
