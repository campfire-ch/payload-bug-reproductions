<!--
Bug report for Payload's GitHub issue form "Functionality Bug (v3)"
(https://github.com/payloadcms/payload/issues/new?template=1.bug_report_v3.yml).
Each "##" section below is one field of that form, in the same order: paste each one into its field.
Template of the payload-bug-report skill. Remove this comment before pasting.
-->

**Title:** Copy to locale throws when a localized named tab has no data in the target locale

## Describe the Bug

A collection with drafts has one localized named tab, `tab`, with a text field `text`. A post is saved in `en` only. Copy to locale from `en` to `fr` (without overwrite) throws, and nothing is copied.

**Expected:** The `fr` draft gets `tab.text` = `EN text`, and the copy does not throw.

**Actual:** The copy throws, and `fr` stays unchanged:

```text
TypeError: Cannot use 'in' operator to search for 'text' in undefined
```

**Cause:** For `fr`, `findByID` returns the key `tab` with the value `undefined`. The [named-tab branch](https://github.com/payloadcms/payload/blob/v3.96.0/packages/ui/src/utilities/copyDataFromLocale.ts#L164-L173) walks the tab whenever `tab.name in toLocaleData`, so the [`text` case](https://github.com/payloadcms/payload/blob/v3.96.0/packages/ui/src/utilities/copyDataFromLocale.ts#L126-L134) evaluates `'text' in undefined`. Arrays, blocks and scalar fields first replace a `null` or `undefined` target with the source value; named tabs do not.

**Versions:** Broken in [3.94.2](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v3.94.2), [3.96.0](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v3.96.0) and [4.0.0-canary.20261215](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v4.0.0-canary.20261215).

**Evidence:** [failing test](https://github.com/campfire-ch/payload-bug-reproductions/blob/a73fdb3c7c60274d7b18b7c635dfde96390f8653/apps/v4.0.0-canary.20261215/repro/int.spec.ts#L52-L90)

```ts
localization: { defaultLocale: 'en', fallback: false, locales: ['en', 'fr'] }

{
  slug: 'posts',
  versions: { drafts: true },
  fields: [
    {
      type: 'tabs',
      tabs: [{ name: 'tab', localized: true, fields: [{ name: 'text', type: 'text' }] }],
    },
  ],
}
```

**Related:** [#13374](https://github.com/payloadcms/payload/issues/13374), fixed by [#13456](https://github.com/payloadcms/payload/pull/13456) in 3.53.0: copy to locale with localized fields inside tabs, about block IDs. This one is a named tab whose target value is `undefined`.

## Link to the code that reproduces this issue

https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab

Start with [`apps/v4.0.0-canary.20261215`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/copy-to-locale-undefined-named-tab/apps/v4.0.0-canary.20261215): Payload's blank template at that exact version, with the reproduction in `repro/`.

## Reproduction Steps

1. `pnpm dev`, open http://localhost:3000/admin/collections/posts/create (logged in automatically). The locale is **en**.
2. In the **Tab** tab, set **Text** to `EN text` and click **Save Draft**. Do not open `fr`.
3. ⋮ menu → **Copy to locale**. **Copy from** `en`, **Copy to** `fr`, **Overwrite existing field data** unchecked.
4. Click **Copy**. An error toast shows `Cannot use 'in' operator to search for 'text' in undefined`, and `fr` still has no text in the tab.

Or run the test, which fails while the bug is present:

```bash
git clone https://github.com/campfire-ch/payload-bug-reproductions.git && cd payload-bug-reproductions
git switch bug/copy-to-locale-undefined-named-tab
cd apps/v4.0.0-canary.20261215
nvm use && corepack enable && pnpm install
pnpm test:int
```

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

Also tested: 3.94.2 and 3.96.0, same Node version, MongoDB in memory.
