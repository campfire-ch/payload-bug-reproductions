import type { CollectionConfig } from 'payload'

export const postsSlug = 'posts'

// Read is public so an anonymous request reaches query parsing. Malformed
// `where` / `data` / `sort` are handled before access control.
export const Posts: CollectionConfig = {
  slug: postsSlug,
  access: {
    read: () => true,
  },
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
    },
  ],
}
