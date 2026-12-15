// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { mongooseAdapter } from '@payloadcms/db-mongodb'

import { Posts } from './collections/Posts'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts],
  db: mongooseAdapter({
    // one transaction per document in bulk operations, one document after the other
    bulkOperationsSingleTransaction: true,
    ensureIndexes: true,
    url: process.env.DATABASE_URL || '',
  }),
  globals: [...(config.globals ?? [])],
})
