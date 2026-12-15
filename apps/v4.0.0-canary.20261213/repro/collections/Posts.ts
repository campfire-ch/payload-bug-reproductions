import type { CollectionConfig } from 'payload'

// One localized, required field and per-locale draft status, as in the report.
// Payload 4 copy: `versions.drafts.localizeStatus` no longer exists. Payload turns per-locale status
// on itself (localization is configured and `title` is localized).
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
  versions: { drafts: true },
}
