// @vitest-environment node
// Integration tests (Local API + REST). Same role as test/_community/int.spec.ts.
//
// Convention used by the version matrix:
//   - `describe('sanity')` must pass in every version. If it fails, the setup is broken, not the bug.
//   - every other test asserts the CORRECT behaviour, so it FAILS where the bug is present.
import type { Payload } from 'payload'

import { copyDataFromLocale } from '@payloadcms/ui/utilities/copyDataFromLocale'
import config from '@payload-config'
import { createPayloadRequest, getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { insightsSlug } from './collections/Insights'
import { postsSlug } from './collections/Posts'
import { devUser } from './credentials'
import { RESTClient } from './helpers/restClient'
import type { User } from './payload-types'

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

describe('bug', () => {
  it('copies a localized named tab into a locale that has no tab data', async () => {
    const doc = await payload.create({
      collection: insightsSlug,
      data: { meta: { title: 'SEO title' } },
      locale: 'de-CH',
      overrideAccess: true,
    })

    const users = await payload.find({
      collection: 'users',
      overrideAccess: true,
      where: { email: { equals: devUser.email } },
    })
    const user = users.docs[0]
    if (!user) throw new Error('missing dev user')
    const req = await createPayloadRequest({
      payload,
      user: { ...user, collection: 'users' } satisfies User,
    })

    // Same function the admin "Copy to locale" server action runs (copyDataFromLocaleHandler).
    await copyDataFromLocale({
      collectionSlug: insightsSlug,
      docID: doc.id,
      fromLocale: 'de-CH',
      overrideData: false,
      req,
      toLocale: 'fr-CH',
    })

    const stored = await payload.findByID({
      id: doc.id,
      collection: insightsSlug,
      draft: true,
      locale: 'fr-CH',
      overrideAccess: true,
    })
    expect(stored.meta?.title).toBe('SEO title')
  })
})
