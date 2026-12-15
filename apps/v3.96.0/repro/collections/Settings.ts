import type { GlobalConfig } from 'payload'

export const settingsSlug = 'settings'

// Globals findOne parses `?data=` itself, before read access.
export const Settings: GlobalConfig = {
  slug: settingsSlug,
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'siteName',
      type: 'text',
    },
  ],
}
