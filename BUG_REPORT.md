<!--
Bug report for Payload's GitHub issue form "Functionality Bug (v3)"
(https://github.com/payloadcms/payload/issues/new?template=1.bug_report_v3.yml).
Each "##" section below is one field of that form, in the same order: paste each one into its field.
Template of the payload-bug-report skill. Remove this comment before pasting.
-->

**Title:** `bulkOperationsSingleTransaction`: bulk update returns documents as updated that were rolled back

## Describe the Bug

With `mongooseAdapter({ bulkOperationsSingleTransaction: true })`, each document of a bulk update should have its own transaction. Instead, they share one: when a document fails, the documents before it are rolled back too, but `payload.update` still returns them as updated.

**Expected:** `doc 1` and `doc 3` are saved and only `doc 2`, whose hook throws, is not (3 transactions begun, 2 committed, 1 rolled back).

**Actual:** `payload.update` resolves with `doc 1` and `doc 3` in `docs` and `doc 2` in `errors`, but `doc 1` is unchanged in the database. 2 transactions are begun, and the final commit runs without a transaction ID. When no document fails, all three share 1 transaction.

**Cause:** `updateOperation` [starts a transaction for the whole operation](https://github.com/payloadcms/payload/blob/5efb6c3beb2e67c4cc9e6ca251701de606a54fbd/packages/payload/src/collections/operations/update.ts#L113), so the [`initTransaction` per document](https://github.com/payloadcms/payload/blob/5efb6c3beb2e67c4cc9e6ca251701de606a54fbd/packages/payload/src/collections/operations/update.ts#L343-L348) returns `false`. A failing document then [rolls back the shared transaction](https://github.com/payloadcms/payload/blob/5efb6c3beb2e67c4cc9e6ca251701de606a54fbd/packages/payload/src/collections/operations/update.ts#L468-L470) and [removes its ID from `req`](https://github.com/payloadcms/payload/blob/5efb6c3beb2e67c4cc9e6ca251701de606a54fbd/packages/payload/src/utilities/killTransaction.ts#L23-L28), so later documents start their own. Adding `!args.req.payload.db.bulkOperationsSingleTransaction` to the condition on line 113 makes all tests pass in 3.94.2 and 4.0.0-canary.20261215.

**Versions:** Broken in [3.94.2](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/bulk-operations-single-transaction-outer-transaction/apps/v3.94.2), [3.96.0](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/bulk-operations-single-transaction-outer-transaction/apps/v3.96.0) and [4.0.0-canary.20261215](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/bulk-operations-single-transaction-outer-transaction/apps/v4.0.0-canary.20261215).

**Evidence:** [failing tests](https://github.com/campfire-ch/payload-bug-reproductions/blob/a687f0a0d0e0d54b83c30486ffb8624b1e886385/apps/v4.0.0-canary.20261215/repro/int.spec.ts#L125-L139), [CI run](https://github.com/campfire-ch/payload-bug-reproductions/actions/runs/49589969076)

```ts
db: mongooseAdapter({ bulkOperationsSingleTransaction: true, url })

// collection `posts`, text fields `title` and `text`
beforeChange: [
  ({ data, originalDoc }) => {
    if (originalDoc?.title === 'doc 2') throw new Error('injected failure')
    return data
  },
]
```

**Related:** [#18494](https://github.com/payloadcms/payload/issues/18494) reports the same for bulk update and delete in 3.90.2; this covers update only, in newer versions. [#18496](https://github.com/payloadcms/payload/pull/18496) is an open PR with this fix.

## Link to the code that reproduces this issue

https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/bulk-operations-single-transaction-outer-transaction

Start with [`apps/v4.0.0-canary.20261215`](https://github.com/campfire-ch/payload-bug-reproductions/tree/bug/bulk-operations-single-transaction-outer-transaction/apps/v4.0.0-canary.20261215): Payload's blank template at that exact version, with the reproduction in `repro/`.

## Reproduction Steps

1. Use the config above with a MongoDB replica set (transactions are off without one).
2. Create three posts with `title` `doc 1`, `doc 2`, `doc 3` and `text` `original`.
3. Bulk update them:

   ```ts
   const result = await payload.update({
     collection: 'posts',
     data: { text: 'updated' },
     overrideAccess: true,
     sort: 'title',
     where: { title: { in: ['doc 1', 'doc 2', 'doc 3'] } },
   })
   ```

4. Read them with `payload.find`, without `req`: `doc 1` has `text: 'updated'` in `result.docs`, but `'original'` in the database.

Or run the test, which fails while the bug is present:

```bash
git clone https://github.com/campfire-ch/payload-bug-reproductions.git && cd payload-bug-reproductions
git switch bug/bulk-operations-single-transaction-outer-transaction
cd apps/v4.0.0-canary.20261215
nvm use && corepack enable && pnpm install
pnpm test:int
```

## Which area(s) are affected?

`area: core`
`db: mongodb`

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

Also tested: 3.94.2 and 3.96.0, same Node version, MongoDB in memory (single-node replica set).
