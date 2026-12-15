import type { CollectionConfig } from 'payload'

export const othersSlug = 'others'

export const Others: CollectionConfig = {
  slug: othersSlug,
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
      name: 'array',
      type: 'array',
      fields: [
        {
          name: 'text',
          type: 'text',
          localized: true,
        },
      ],
    },
    {
      name: 'blocks',
      type: 'blocks',
      blocks: [
        {
          slug: 'textBlock',
          fields: [{ name: 'value', type: 'text', localized: true }],
        },
        {
          slug: 'numberBlock',
          fields: [{ name: 'value', type: 'number', localized: true }],
        },
      ],
    },
  ],
}
