// @vitest-environment node
// Integration tests (Local API + REST). Same role as test/_community/int.spec.ts.
//
// Convention used by the version matrix:
//   - `describe('sanity')` must pass in every version. If it fails, the setup is broken, not the bug.
//   - every other test asserts the CORRECT behaviour, so it FAILS where the bug is present.
import type { Payload } from 'payload'

import config from '@payload-config'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { postsSlug } from './collections/Posts'
import { RESTClient } from './helpers/restClient'
import { reproQueue } from './jobs'
import { control, resetControl } from './jobs/control'

let payload: Payload
let restClient: RESTClient

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  restClient = new RESTClient(payload.config)
  await restClient.login()
})

afterAll(async () => {
  await payload?.destroy?.()
})

describe('sanity', () => {
  it('local API works', async () => {
    const doc = await payload.create({
      collection: postsSlug,
      data: { title: 'LOCAL API EXAMPLE' },
      overrideAccess: true, // explicit: the default changed in Payload 4
    })
    expect(doc.title).toEqual('LOCAL API EXAMPLE')
  })

  it('REST API works', async () => {
    const res = await restClient.POST(`/${postsSlug}`, {
      body: JSON.stringify({ title: 'REST API EXAMPLE' }),
    })
    const data = await res.json()
    expect(data.doc.title).toEqual('REST API EXAMPLE')
  })
})

// What the test reads back after the run: the payload-jobs row (null if deleted) and step2's counter.
type Observed = {
  outsideWriteLease: { after: unknown; before: unknown }
  row: null | Record<string, unknown>
  runError: null | string
  step2Count: number
}

const readJob = async (id: number | string) =>
  (await payload.findByID({
    collection: 'payload-jobs',
    depth: 0,
    disableErrors: true,
    id,
    overrideAccess: true,
  })) as null | Record<string, unknown>

const lease = (row: null | Record<string, unknown>) => ({
  completedAt: row?.completedAt,
  processing: row?.processing,
  processingToken: row?.processingToken,
  processingUntil: row?.processingUntil,
})

/**
 * Queue reproWorkflow, start the runner, perform `outsideWrite` while step1 is blocked,
 * release step1, await the run and read the job row back.
 */
const runWithOutsideWrite = async (
  label: string,
  outsideWrite: (id: number | string) => Promise<unknown>,
): Promise<Observed> => {
  resetControl()
  const job = await payload.jobs.queue({
    input: {},
    overrideAccess: true,
    queue: reproQueue,
    workflow: 'reproWorkflow',
  })

  const run = payload.jobs.run({ overrideAccess: true, queue: reproQueue })
  await control.step1Started.promise

  const before = lease(await readJob(job.id))
  await outsideWrite(job.id)
  const after = lease(await readJob(job.id))

  control.releaseStep1.resolve()
  let runError: null | string = null
  try {
    await run
  } catch (err) {
    runError = err instanceof Error ? err.message : String(err)
  }

  const row = await readJob(job.id)
  const observed: Observed = {
    outsideWriteLease: { after, before },
    row: row && {
      completedAt: row.completedAt,
      error: row.error,
      hasError: row.hasError,
      processing: row.processing,
      processingToken: row.processingToken,
      processingUntil: row.processingUntil,
      totalTried: row.totalTried,
    },
    runError,
    step2Count: control.step2Count,
  }
  // straight to stdout: Vitest 5 hides console output of passing tests
  process.stdout.write(`[${label}] observed:\n${JSON.stringify(observed, null, 2)}\n`)
  return observed
}

describe('bug', () => {
  it('Case A: keeps a job cancelled while step1 runs (step2 does not run, row is not deleted)', async () => {
    const { row, step2Count } = await runWithOutsideWrite('Case A cancel', (id) =>
      payload.jobs.cancelByID({ id, overrideAccess: true }),
    )

    expect(step2Count).toBe(0)
    expect(row).not.toBeNull()
    expect((row?.error as { cancelled?: boolean } | undefined)?.cancelled).toBe(true)
    expect(row?.hasError).toBe(true)
  })

  it('Case B: keeps a job that another process marked failed while step1 runs (step2 does not run)', async () => {
    const { row, step2Count } = await runWithOutsideWrite('Case B failed elsewhere', (id) =>
      payload.update({
        collection: 'payload-jobs',
        data: { error: { message: 'marked failed by another process' }, hasError: true },
        depth: 0,
        id,
        overrideAccess: true,
      }),
    )

    expect(step2Count).toBe(0)
    expect(row).not.toBeNull()
    expect(row?.hasError).toBe(true)
    expect((row?.error as { message?: string } | undefined)?.message).toBe(
      'marked failed by another process',
    )
  })
})
