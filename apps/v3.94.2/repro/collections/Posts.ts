import type { CollectionConfig } from 'payload'

// One localized, required field and per-locale draft status, as in the report.
// In Payload 3 `versions.drafts.localizeStatus` also needs `experimental.localizeStatus` (repro.config.ts).
// In Payload 4 both are gone and per-locale status is automatic (see the v4 app's local copy).
export const postsSlug = 'posts'

export const Posts: CollectionConfig = {
  slug: postsSlug,
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      localized: true,
      required: true,
    },
  ],
  versions: { drafts: { localizeStatus: true } },
}
