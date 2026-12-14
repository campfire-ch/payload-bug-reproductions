import type { CollectionConfig } from 'payload'

// Same collection with per-locale draft status, as the Payload team suggested.
// Payload 4 copy: `versions.drafts.localizeStatus` no longer exists, Payload turns it on itself
// (localization is configured and `title` is localized). Same for `posts` in this version.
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
  versions: { drafts: true },
}
