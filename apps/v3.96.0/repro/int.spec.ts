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

import { othersSlug } from './collections/Others'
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
    const res = await restClient.POST(`/${postsSlug}`, {
      body: JSON.stringify({ title: 'REST API EXAMPLE' }),
    })
    const data = await res.json()
    expect(data.doc.title).toEqual('REST API EXAMPLE')
  })
})

// Publishing one locale merges the incoming rows onto the stored rows of the other locales
// (mergeLocalizedData). Rows should be paired by id, not by index.
describe('bug', () => {
  const publish = (id: number | string, locale: 'en' | 'fr', data: Record<string, unknown>) =>
    payload.update({
      collection: othersSlug,
      id,
      data: { ...data, _status: 'published' },
      locale,
      overrideAccess: true,
    })

  const readPublished = (id: number | string, locale: 'en' | 'fr') =>
    payload.findByID({ collection: othersSlug, id, draft: false, locale, overrideAccess: true })

  it('keeps each array row its own locales when publishing one locale with reordered rows', async () => {
    const post = await payload.create({
      collection: othersSlug,
      data: {
        _status: 'published',
        array: [{ text: 'A EN text' }, { text: 'B EN text' }],
        title: 'array reorder',
      },
      locale: 'en',
      overrideAccess: true,
    })
    const [a, b] = post.array ?? []
    await publish(post.id, 'fr', {
      array: [
        { id: a?.id, text: 'A FR text' },
        { id: b?.id, text: 'B FR text' },
      ],
    })

    // Move row B before row A and publish English only
    await publish(post.id, 'en', {
      array: [
        { id: b?.id, text: 'B EN text' },
        { id: a?.id, text: 'A EN text' },
      ],
    })

    const fr = await readPublished(post.id, 'fr')
    expect(fr.array?.map(({ id, text }) => ({ id, text }))).toEqual([
      { id: b?.id, text: 'B FR text' },
      { id: a?.id, text: 'A FR text' },
    ])
  })

  it('keeps each array row its own locales when publishing one locale with an inserted row', async () => {
    const post = await payload.create({
      collection: othersSlug,
      data: {
        _status: 'published',
        array: [{ text: 'A EN text' }],
        title: 'array insert',
      },
      locale: 'en',
      overrideAccess: true,
    })
    const [a] = post.array ?? []
    await publish(post.id, 'fr', { array: [{ id: a?.id, text: 'A FR text' }] })

    // Insert a new row before row A and publish English only
    await publish(post.id, 'en', {
      array: [{ text: 'New EN text' }, { id: a?.id, text: 'A EN text' }],
    })

    const fr = await readPublished(post.id, 'fr')
    expect(fr.array?.map(({ text }) => text ?? null)).toEqual([null, 'A FR text'])
  })

  it('publishes one locale when blocks of different types change places', async () => {
    const post = await payload.create({
      collection: othersSlug,
      data: {
        _status: 'published',
        blocks: [
          { blockType: 'textBlock' as const, value: 'EN text' },
          { blockType: 'numberBlock' as const, value: 1 },
        ],
        title: 'blocks reorder',
      },
      locale: 'en',
      overrideAccess: true,
    })
    const [textBlock, numberBlock] = post.blocks ?? []
    await publish(post.id, 'fr', {
      blocks: [
        { id: textBlock?.id, blockType: 'textBlock', value: 'FR text' },
        { id: numberBlock?.id, blockType: 'numberBlock', value: 2 },
      ],
    })

    // Move the number block before the text block and publish English only
    await publish(post.id, 'en', {
      blocks: [
        { id: numberBlock?.id, blockType: 'numberBlock', value: 1 },
        { id: textBlock?.id, blockType: 'textBlock', value: 'EN text' },
      ],
    })

    const fr = await readPublished(post.id, 'fr')
    expect(fr.blocks?.map(({ blockType, value }) => ({ blockType, value }))).toEqual([
      { blockType: 'numberBlock', value: 2 },
      { blockType: 'textBlock', value: 'FR text' },
    ])
  })
})
