// @vitest-environment node
// Integration tests (Local API + REST). Same role as test/_community/int.spec.ts.
//
// Convention used by the version matrix:
//   - `describe('sanity')` must pass in every version. If it fails, the setup is broken, not the bug.
//   - every other test asserts the CORRECT behaviour, so it FAILS where the bug is present.
import type { Payload } from 'payload'

import config from '@payload-config'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { failingTitle, postsSlug, running } from './collections/Posts'
import { RESTClient } from './helpers/restClient'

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

const fourTitles = ['doc 1', 'doc 2', 'doc 3', 'doc 4']

// Creates one post per title, deletes them with one bulk delete, and returns what Payload reported, what is
// still stored, and how the delete ran. The spy calls the real adapter method.
const bulkDelete = async (titles: string[]) => {
  const ids: (number | string)[] = []
  for (const title of titles) {
    const doc = await payload.create({
      collection: postsSlug,
      data: { title },
      overrideAccess: true,
    })
    ids.push(doc.id)
  }

  running.current = 0
  running.max = 0
  const begin = vi.spyOn(payload.db, 'beginTransaction')

  try {
    const result = await payload.delete({
      collection: postsSlug,
      depth: 0,
      // no transaction around the whole operation, only the one per document
      disableTransaction: true,
      overrideAccess: true,
      where: { id: { in: ids } },
    })
    const transactions = begin.mock.calls.length

    // no `req`: reads outside the transactions of the delete
    const { docs: stored } = await payload.find({
      collection: postsSlug,
      depth: 0,
      overrideAccess: true,
      sort: 'title',
      where: { id: { in: ids } },
    })

    return {
      errors: result.errors.map(({ id, message }) => `${titles[ids.indexOf(id)]}: ${message}`),
      maxRunning: running.max,
      returned: result.docs.map(({ title }) => title).sort(),
      stored: stored.map(({ title }) => title),
      transactions,
    }
  } finally {
    begin.mockRestore()
  }
}

describe('sanity', () => {
  it('transactions and bulkOperationsSingleTransaction are enabled', async () => {
    // transactionOptions is false when MongoDB has no replica set
    expect(payload.db).toMatchObject({
      bulkOperationsSingleTransaction: true,
      transactionOptions: expect.any(Object),
    })
    const id = await payload.db.beginTransaction()
    expect(id).toBeTruthy()
    await payload.db.rollbackTransaction(id!)
  })

  it('the hook sees overlapping deletes when bulkOperationsSingleTransaction is off', async () => {
    payload.db.bulkOperationsSingleTransaction = false
    try {
      const { errors, maxRunning, stored } = await bulkDelete(fourTitles)
      expect(maxRunning).toBeGreaterThan(1)
      expect(errors).toEqual([])
      expect(stored).toEqual([])
    } finally {
      payload.db.bulkOperationsSingleTransaction = true
    }
  })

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

describe('bug', () => {
  it('deletes one document at a time', async () => {
    const { maxRunning } = await bulkDelete(fourTitles)
    expect(maxRunning).toBe(1)
  })

  it('deletes each document in its own transaction', async () => {
    const { transactions } = await bulkDelete(fourTitles)
    expect(transactions).toBe(4)
  })

  it('keeps the other documents deleted when one document fails', async () => {
    // bulk delete starts with the newest post, so the failing document is the first one
    const { errors, returned, stored } = await bulkDelete(['doc 1', 'doc 2', failingTitle])
    expect({ errors, returned, stored }).toEqual({
      errors: [`${failingTitle}: injected failure`],
      returned: ['doc 1', 'doc 2'],
      stored: [failingTitle],
    })
  })
})
