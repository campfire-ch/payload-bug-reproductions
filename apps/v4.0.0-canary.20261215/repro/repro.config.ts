// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { Others } from './collections/Others'
import { Posts } from './collections/Posts'

// Payload 4 turns on per-locale draft status by itself (localization + drafts + a localized field).
export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts, Others],
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'en',
    fallback: false,
    locales: ['en', 'fr'],
  },
})
