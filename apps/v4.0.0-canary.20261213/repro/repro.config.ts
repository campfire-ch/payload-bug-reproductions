// The bug's Payload config. Version-specific copy (repro.localFiles): Payload 4 has no experimental.localizeStatus.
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
