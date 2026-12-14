import type { CollectionConfig } from 'payload'

// The collection from the report: drafts without autosave, one localized field,
// no `localizeStatus` (the pre-localizeStatus behaviour).
export const postsSlug = 'posts'

export const Posts: CollectionConfig = {
  slug: postsSlug,
  access: {
    create: () => true,
    read: () => true,
    update: () => true,
  },
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      localized: true,
    },
  ],
  versions: { drafts: true },
}
