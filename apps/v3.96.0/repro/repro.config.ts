// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { LocalizedStatusPosts } from './collections/LocalizedStatusPosts'
import { Posts } from './collections/Posts'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts, LocalizedStatusPosts],
  // Payload 3 only: lets `versions.drafts.localizeStatus` take effect. `posts` does not set it,
  // so it keeps the old behaviour.
  experimental: { ...config.experimental, localizeStatus: true },
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'en',
    fallback: false,
    locales: ['en', 'es'],
  },
})
