import type { CollectionConfig } from 'payload'

export const insightsSlug = 'insights'

// A localized named tab. The tab value for a locale that was never saved is missing,
// which is the shape copy-to-locale has to handle.
export const Insights: CollectionConfig = {
  slug: insightsSlug,
  versions: {
    drafts: true,
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          name: 'meta',
          label: 'SEO',
          localized: true,
          fields: [
            {
              name: 'title',
              type: 'text',
            },
          ],
        },
      ],
    },
  ],
}
