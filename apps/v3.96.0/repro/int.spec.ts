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

// What the French editor does: save the changed shared layout as a draft, then "Publish in French"
// (publishSpecificLocale), as the admin panel sends it.
const saveDraftThenPublishFrench = async (id: number | string, layout: any[]) => {
  await payload.update({
    collection: postsSlug,
    data: { _status: 'draft', layout, title: 'Page française' },
    draft: true,
    id,
    locale: 'fr',
    overrideAccess: true,
  })
  return payload.update({
    collection: postsSlug,
    data: { _status: 'published', layout, title: 'Page française' },
    id,
    locale: 'fr',
    overrideAccess: true,
    publishSpecificLocale: 'fr',
  } as any)
}

const englishTexts = (doc: any) => doc.layout.map((block: any) => block.text ?? null)

describe('bug', () => {
  it('"Publish in French" fails validation when the shared layout leaves English with an empty required field', async () => {
    const { blockId, id } = await createPublishedInBothLocales()
    // The French editor adds a block and fills it in French only: text.en (required) stays empty.
    const publish = saveDraftThenPublishFrench(id, [
      { blockType: 'content' as const, id: blockId, text: 'FR 1' },
      { blockType: 'content' as const, text: 'FR 2' },
    ])
    const error = await publish.then(
      () => null,
      (err: unknown) => err,
    )
    const english = englishTexts(await readPublished(id, 'en'))
    expect(
      error,
      `the publish succeeded; published English page: ${JSON.stringify(english)}`,
    ).toBeInstanceOf(Error)
    expect(english).toEqual(['EN 1'])
  })

  it('"Publish in French" does not remove a block from the published English page', async () => {
    const { blockId, id } = await createPublishedInBothLocales()
    const second: any = await payload.update({
      collection: postsSlug,
      data: {
        _status: 'published',
        layout: [
          { blockType: 'content' as const, id: blockId, text: 'EN 1' },
          { blockType: 'content' as const, text: 'EN 2' },
        ],
      },
      id,
      locale: 'en',
      overrideAccess: true,
      publishSpecificLocale: 'en',
    } as any)
    const secondId = second.layout[1].id
    await payload.update({
      collection: postsSlug,
      data: {
        _status: 'published',
        layout: [
          { blockType: 'content' as const, id: blockId, text: 'FR 1' },
          { blockType: 'content' as const, id: secondId, text: 'FR 2' },
        ],
      },
      id,
      locale: 'fr',
      overrideAccess: true,
      publishSpecificLocale: 'fr',
    } as any)
    expect(englishTexts(await readPublished(id, 'en'))).toEqual(['EN 1', 'EN 2'])

    // The French editor removes the second block, saves a draft and publishes French only.
    await saveDraftThenPublishFrench(id, [
      { blockType: 'content' as const, id: blockId, text: 'FR 1' },
    ]).catch(
      () => undefined, // rejecting the publish is acceptable too
    )
    expect(englishTexts(await readPublished(id, 'en')), 'published English page').toEqual([
      'EN 1',
      'EN 2',
    ])
  })
})
