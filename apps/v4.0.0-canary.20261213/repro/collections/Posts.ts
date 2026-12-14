import type { CollectionConfig } from 'payload'

export const postsSlug = 'posts'

// A page with a shared (non-localized) layout. Each block has localized, required text.
// Version-specific copy (repro.localFiles): Payload 4 sets versions.drafts.localizeStatus itself.
export const Posts: CollectionConfig = {
  slug: postsSlug,
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    drafts: true,
  },
  fields: [
    { name: 'title', type: 'text', localized: true, required: true },
    {
      name: 'layout',
      type: 'blocks',
      // not localized: every locale shares the same list of blocks
      blocks: [
        {
          slug: 'content',
          fields: [{ name: 'text', type: 'text', localized: true, required: true }],
        },
      ],
    },
  ],
}
