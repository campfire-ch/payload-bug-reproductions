// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { Posts } from './collections/Posts'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts],
  // Payload 3 only: lets `versions.drafts.localizeStatus` on `posts` take effect.
  experimental: { ...config.experimental, localizeStatus: true },
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'en',
    fallback: false,
    // labels as in the report, so the pills read "English" / "Deutsch"
    locales: [
      { code: 'en', label: 'English' },
      { code: 'de', label: 'Deutsch' },
    ],
  },
})
