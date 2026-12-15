// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { Others } from './collections/Others'
import { Posts } from './collections/Posts'

// Payload 3.x: per-locale draft status needs both flags (Payload 4 turns it on by itself).
const OthersWithLocalizedStatus = {
  ...Others,
  versions: { drafts: { localizeStatus: true } },
}

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts, OthersWithLocalizedStatus],
  experimental: { ...config.experimental, localizeStatus: true },
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'en',
    fallback: false,
    locales: ['en', 'fr'],
  },
})
