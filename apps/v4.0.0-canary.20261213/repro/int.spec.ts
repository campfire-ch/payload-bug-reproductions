// @vitest-environment node
// Integration tests (Local API + REST). Same role as test/_community/int.spec.ts.
//
// Convention used by the version matrix:
//   - `describe('sanity')` must pass in every version. If it fails, the setup is broken, not the bug.
//   - every other test asserts the CORRECT behaviour, so it FAILS where the bug is present.
//
// The bug is in the admin's Versions tab (getVersionLabel), so the bug test is in e2e.spec.ts.
// The sanity tests here check that the data the Versions view reads is right.
import type { Payload } from 'payload'

import config from '@payload-config'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { postsSlug } from './collections/Posts'
import { RESTClient } from './helpers/restClient'
import { publishLocale, saveDraft } from './publish'
import { currentlyPublishedVersion, newestListedVersion } from './versionsView'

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
      locale: 'en',
      overrideAccess: true, // explicit: the default changed in Payload 4
    })
    expect(doc.title).toEqual('LOCAL API EXAMPLE')
  })

  it('REST API works', async () => {
    // ?locale=en: `title` is localized and required
    const res = await restClient.POST(`/${postsSlug}?locale=en`, {
      body: JSON.stringify({ title: 'REST API EXAMPLE' }),
    })
    const data = await res.json()
    expect(data.doc.title).toEqual('REST API EXAMPLE')
  })

  it('after en draft, de publish, en publish, the Versions view data marks de as published', async () => {
    // the report's steps 1-3
    const draft = await saveDraft(payload, 'en', 'en title')
    await publishLocale(payload, draft.id, 'de', 'de title')
    await publishLocale(payload, draft.id, 'en')

    // Both locales are published on the document.
    const published = await payload.findByID({
      collection: postsSlug,
      draft: false,
      id: draft.id,
      locale: 'all',
      overrideAccess: true,
    })
    expect(published.title).toEqual({ de: 'de title', en: 'en title' })

    // The version the Versions view picks as `currentlyPublishedVersion` for de is the newest one.
    const live = await currentlyPublishedVersion(payload, draft.id, 'de')
    const newest = await newestListedVersion(payload, draft.id, 'de')
    expect(live?.id).toEqual(newest?.id)
    expect(live?.version._status).toEqual('published')
    expect(live?.version.title).toEqual('de title')
  })
})
