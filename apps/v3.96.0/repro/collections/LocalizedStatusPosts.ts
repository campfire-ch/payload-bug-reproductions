import type { CollectionConfig } from 'payload'

// Same collection with per-locale draft status, as the Payload team suggested.
// In Payload 3 this needs `versions.drafts.localizeStatus` here and `experimental.localizeStatus`
// in the config. In Payload 4 it is automatic (see the v4 app's local copy of this file).
export const localizedStatusPostsSlug = 'localized-status-posts'

export const LocalizedStatusPosts: CollectionConfig = {
  slug: localizedStatusPostsSlug,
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
  versions: { drafts: { localizeStatus: true } },
}
