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

import { postsSlug } from './collections/Posts'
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

// Creates one post per title, updates all of them with one bulk update, and returns what Payload
// reported, what is stored, and the transaction calls. The spies call the real adapter methods.
const bulkUpdate = async (titles: string[]) => {
  const ids: (number | string)[] = []
  for (const title of titles) {
    const doc = await payload.create({
      collection: postsSlug,
      data: { title, text: 'original' },
      overrideAccess: true,
    })
    ids.push(doc.id)
  }

  const begin = vi.spyOn(payload.db, 'beginTransaction')
  const commit = vi.spyOn(payload.db, 'commitTransaction')
  const rollback = vi.spyOn(payload.db, 'rollbackTransaction')

  try {
    const result = await payload.update({
      collection: postsSlug,
      data: { text: 'updated' },
      depth: 0,
      overrideAccess: true,
      sort: 'title',
      where: { id: { in: ids } },
    })

    const transactions = {
      begin: begin.mock.calls.length,
      commitWithID: commit.mock.calls.filter(([id]) => Boolean(id)).length,
      commitWithoutID: commit.mock.calls.filter(([id]) => !id).length,
      rollback: rollback.mock.calls.length,
    }

    // no `req`: reads outside the transaction of the update
    const { docs: stored } = await payload.find({
      collection: postsSlug,
      depth: 0,
      overrideAccess: true,
      sort: 'title',
      where: { id: { in: ids } },
    })

    return {
      errors: result.errors.map(({ id, message }) => ({
        message,
        title: titles[ids.indexOf(id)],
      })),
      returned: result.docs.map(({ text, title }) => `${title}: ${text}`),
      stored: stored.map(({ text, title }) => `${title}: ${text}`),
      transactions,
    }
  } finally {
    begin.mockRestore()
    commit.mockRestore()
    rollback.mockRestore()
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

  it('reports only the failing document as an error', async () => {
    const { errors, returned } = await bulkUpdate(['doc 1', 'doc 2', 'doc 3'])
    expect(errors).toEqual([{ message: 'injected failure', title: 'doc 2' }])
    expect(returned).toEqual(['doc 1: updated', 'doc 3: updated'])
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
  it('keeps the documents updated before a failing document', async () => {
    const { stored } = await bulkUpdate(['doc 1', 'doc 2', 'doc 3'])
    expect(stored).toEqual(['doc 1: updated', 'doc 2: original', 'doc 3: updated'])
  })

  it('rolls back only the transaction of the failing document', async () => {
    const { transactions } = await bulkUpdate(['doc 1', 'doc 2', 'doc 3'])
    expect(transactions).toEqual({ begin: 3, commitWithID: 2, commitWithoutID: 0, rollback: 1 })
  })

  it('updates each document in its own transaction', async () => {
    const { stored, transactions } = await bulkUpdate(['doc 1', 'doc 3', 'doc 4'])
    expect(stored).toEqual(['doc 1: updated', 'doc 3: updated', 'doc 4: updated'])
    expect(transactions).toEqual({ begin: 3, commitWithID: 3, commitWithoutID: 0, rollback: 0 })
  })
})
