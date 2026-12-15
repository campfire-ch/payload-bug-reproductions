// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { Posts } from './collections/Posts'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts],
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'en',
    fallback: false,
    locales: ['en', 'fr'],
  },
})
