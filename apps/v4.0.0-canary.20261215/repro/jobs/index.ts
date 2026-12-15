// One queue "repro", one workflow "reproWorkflow": step1 (blocked until the test releases it), then step2.
import type { TaskConfig, WorkflowConfig } from 'payload'

import { control } from './control'

export const reproQueue = 'repro'

export const tasks: TaskConfig[] = [
  {
    slug: 'step1',
    handler: async () => {
      control.step1Started.resolve()
      await control.releaseStep1.promise
      return { output: {} }
    },
  },
  {
    slug: 'step2',
    handler: async () => {
      control.step2Count++
      return { output: {} }
    },
  },
]

export const workflows: WorkflowConfig[] = [
  {
    slug: 'reproWorkflow',
    queue: reproQueue,
    handler: async ({ tasks }) => {
      await tasks.step1('step1', { input: {} })
      await tasks.step2('step2', { input: {} })
    },
  },
]
