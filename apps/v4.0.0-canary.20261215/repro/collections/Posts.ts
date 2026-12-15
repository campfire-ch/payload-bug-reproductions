import type { CollectionConfig } from 'payload'

export const postsSlug = 'posts'

// The template's posts collection with drafts and one localized named tab. The tab value for a
// locale that was never saved is missing, which is the shape copy-to-locale has to handle.
// `title` is only there for the sanity tests and the seed.
export const Posts: CollectionConfig = {
  slug: postsSlug,
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    drafts: true,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
    },
    {
      type: 'tabs',
      tabs: [
        {
          name: 'tab',
          localized: true,
          fields: [
            {
              name: 'text',
              type: 'text',
            },
          ],
        },
      ],
    },
  ],
}
