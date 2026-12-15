import type { CollectionConfig } from 'payload'

export const postsSlug = 'posts'

export const failingTitle = 'doc 2'

export const Posts: CollectionConfig = {
  slug: postsSlug,
  admin: {
    defaultColumns: ['title', 'text'],
    useAsTitle: 'title',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
    },
    {
      name: 'text',
      type: 'text',
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        // only updates have an originalDoc, so creating the document works
        if (originalDoc?.title === failingTitle) {
          throw new Error('injected failure')
        }
        return data
      },
    ],
  },
}
