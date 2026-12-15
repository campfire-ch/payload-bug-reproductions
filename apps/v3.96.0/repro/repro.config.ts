// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { Insights } from './collections/Insights'
import { Posts } from './collections/Posts'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts, Insights],
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'de-CH',
    fallback: false,
    locales: [
      { code: 'de-CH', label: 'German (CH)' },
      { code: 'fr-CH', label: 'French (CH)' },
    ],
  },
})
