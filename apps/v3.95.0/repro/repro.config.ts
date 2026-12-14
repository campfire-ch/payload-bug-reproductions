// The bug's Payload config. Shared by every version in apps/*.
import type { Config } from 'payload'

import { Posts } from './collections/Posts'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts],
  experimental: {
    ...(config.experimental ?? {}),
    localizeStatus: true,
  },
  globals: [...(config.globals ?? [])],
  localization: {
    defaultLocale: 'en',
    fallback: false,
    locales: ['en', 'fr'],
    // defaultLocalePublishOption left unset: the main Publish button is the all-locales action
  },
})
