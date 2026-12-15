// The bug's Payload config. Shared by every version in apps/*.
// config.ts builds the version's base config (from Payload's blank template) and passes it through here,
// so anything can be changed: collections, globals, localization, plugins, hooks...
import type { Config } from 'payload'

import { Posts } from './collections/Posts'
import { tasks, workflows } from './jobs'

export const applyRepro = (config: Config): Config => ({
  ...config,
  collections: [...(config.collections ?? []), Posts],
  globals: [...(config.globals ?? [])],
  jobs: {
    // no access control on the runner; every Local API call also passes overrideAccess: true
    access: { cancel: () => true, queue: () => true, run: () => true },
    deleteJobOnComplete: true,
    // 3.x only: run the payload-jobs collection hooks on the runner's updates (removed in 4.x)
    runHooks: true,
    tasks,
    workflows,
  },
})
