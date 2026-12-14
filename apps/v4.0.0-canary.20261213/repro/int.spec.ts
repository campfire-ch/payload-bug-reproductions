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
    const res = await restClient.POST(`/${postsSlug}?locale=en`, {
      body: JSON.stringify({ title: 'REST API EXAMPLE' }),
    })
    const data = await res.json()
    expect(data.doc.title).toEqual('REST API EXAMPLE')
  })
})

// en and fr both published, sharing one block: { text: { en: 'EN 1', fr: 'FR 1' } }
const createPublishedInBothLocales = async () => {
  const doc: any = await payload.create({
    collection: postsSlug,
    data: {
      _status: 'published',
      layout: [{ blockType: 'content', text: 'EN 1' }],
      title: 'English page',
    },
    locale: 'en',
    overrideAccess: true,
  })
  const blockId = doc.layout[0].id
  await payload.update({
    collection: postsSlug,
    data: {
      _status: 'published',
      layout: [{ blockType: 'content', id: blockId, text: 'FR 1' }],
      title: 'Page française',
    },
    id: doc.id,
    locale: 'fr',
    overrideAccess: true,
    publishSpecificLocale: 'fr',
  } as any)
  return { blockId, id: doc.id }
}

const readPublished = async (id: number | string, locale: 'all' | 'en' | 'fr'): Promise<any> =>
  payload.findByID({ collection: postsSlug, draft: false, id, locale, overrideAccess: true })

describe('sanity', () => {
  it('starts with en and fr published, sharing one block', async () => {
    const { id } = await createPublishedInBothLocales()
    const doc = await readPublished(id, 'all')
    expect(doc._status).toEqual({ en: 'published', fr: 'published' })
    expect(doc.layout).toHaveLength(1)
    expect(doc.layout[0].text).toEqual({ en: 'EN 1', fr: 'FR 1' })
  })
})

describe('bug', () => {
  it('"Publish in French" does not publish an English page with an empty required field', async () => {
    const { blockId, id } = await createPublishedInBothLocales()
    // The French editor adds a block to the shared layout and fills it in French only.
    const frenchLayout = [
      { blockType: 'content' as const, id: blockId, text: 'FR 1' },
      { blockType: 'content' as const, text: 'FR 2' },
    ]
    await payload.update({
      collection: postsSlug,
      data: { _status: 'draft', layout: frenchLayout, title: 'Page française' },
      draft: true,
      id,
      locale: 'fr',
      overrideAccess: true,
    })
    // "Publish in French" (publishSpecificLocale), as the admin panel sends it.
    await payload
      .update({
        collection: postsSlug,
        data: { _status: 'published', layout: frenchLayout, title: 'Page française' },
        id,
        locale: 'fr',
        overrideAccess: true,
        publishSpecificLocale: 'fr',
      } as any)
      .catch(() => undefined) // rejecting the publish is an acceptable outcome

    const english = await readPublished(id, 'en')
    const invalidBlocks = english.layout.filter((block: any) => !block.text)
    expect(
      invalidBlocks,
      `published English page: ${JSON.stringify(english.layout.map((b: any) => ({ text: b.text ?? null })))}`,
    ).toEqual([])
  })
})
