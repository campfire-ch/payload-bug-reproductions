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

// Step 1-2 of the report: en draft with content, fr draft left empty (required title is "").
const createEnglishDraftWithEmptyFrench = async () => {
  const doc = await payload.create({
    collection: postsSlug,
    data: { _status: 'draft', body: 'English body', title: 'English title' },
    draft: true,
    locale: 'en',
    overrideAccess: true,
  })
  await payload.update({
    collection: postsSlug,
    data: { _status: 'draft', body: '', title: '' },
    draft: true,
    id: doc.id,
    locale: 'fr',
    overrideAccess: true,
  })
  return doc.id
}

const readAllLocales = async (id: number | string): Promise<any> =>
  payload.findByID({ collection: postsSlug, draft: true, id, locale: 'all', overrideAccess: true })

// Nested under sanity: these show the setup matches the report and must hold in every version.
describe('sanity', () => {
  describe('control', () => {
    it('starts with both locales in draft and an empty French title', async () => {
      const id = await createEnglishDraftWithEmptyFrench()
      const before = await readAllLocales(id)
      expect(before._status).toEqual({ en: 'draft', fr: 'draft' })
      expect(before.title.en).toBe('English title')
      expect(before.title.fr ?? '').toBe('')
    })

    it('publishSpecificLocale: en publishes English only', async () => {
      const id = await createEnglishDraftWithEmptyFrench()
      await payload.update({
        collection: postsSlug,
        data: { _status: 'published' },
        id,
        locale: 'en',
        overrideAccess: true,
        publishSpecificLocale: 'en',
      } as any)
      const after = await readAllLocales(id)
      expect(after._status).toEqual({ en: 'published', fr: 'draft' })
    })

    // The report says locale: 'all' behaves like publishAllLocales. It does not: it validates every locale and throws.
    it("locale: 'all' rejects publishing when French title is empty", async () => {
      const id = await createEnglishDraftWithEmptyFrench()
      await expect(
        payload.update({
          collection: postsSlug,
          data: { _status: 'published' },
          id,
          locale: 'all',
          overrideAccess: true,
        }),
      ).rejects.toThrow(/Title \(fr\)/)
      const after = await readAllLocales(id)
      expect(after._status).toEqual({ en: 'draft', fr: 'draft' })
    })
  })
})

describe('bug', () => {
  const expectFrenchNotPublished = (after: any) => {
    expect(after._status?.fr, `fr was published with title ${JSON.stringify(after.title?.fr)} (required)`).not.toBe(
      'published',
    )
  }

  it('does not publish a locale whose required title is empty (Local API, publishAllLocales: true)', async () => {
    const id = await createEnglishDraftWithEmptyFrench()
    await payload
      .update({
        collection: postsSlug,
        data: { _status: 'published' },
        id,
        overrideAccess: true,
        publishAllLocales: true,
      } as any)
      .catch(() => undefined) // a ValidationError is an acceptable outcome
    expectFrenchNotPublished(await readAllLocales(id))
  })

  it('does not publish a locale whose required title is empty (REST, default admin Publish button)', async () => {
    const id = await createEnglishDraftWithEmptyFrench()
    // the request the admin panel sends for the main "Publish changes" button
    await restClient.PATCH(`/${postsSlug}/${id}?locale=en&publishAllLocales=true`, {
      body: JSON.stringify({ _status: 'published' }),
    })
    expectFrenchNotPublished(await readAllLocales(id))
  })
})
