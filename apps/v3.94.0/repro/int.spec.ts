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
import { settingsSlug } from './collections/Settings'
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const errorMessage = (body: unknown): unknown => {
  if (!isRecord(body) || !Array.isArray(body.errors)) return undefined
  const [first] = body.errors
  return isRecord(first) ? first.message : undefined
}

const get = async (path: `/${string}`) => {
  const response = await restClient.GET(path, { auth: false })
  const body: unknown = await response.json()
  return { body, status: response.status }
}

const detail = (result: { body: unknown; status: number }) => {
  if (result.status === 200 && isRecord(result.body) && Array.isArray(result.body.docs)) {
    return `${result.status} totalDocs=${String(result.body.totalDocs)} (where was not applied)`
  }
  return `${result.status} ${JSON.stringify(result.body)}`
}

const expectPublic400 = (result: { body: unknown; status: number }, param: string) => {
  const rendered = detail(result)
  expect(result.status, rendered).toBe(400)
  expect(errorMessage(result.body), rendered).toEqual(expect.any(String))
  expect(String(errorMessage(result.body)), rendered).toMatch(new RegExp(param, 'i'))
  expect(String(errorMessage(result.body)), rendered).not.toBe('Something went wrong.')
}

const titles = (body: unknown): string[] => {
  if (!isRecord(body) || !Array.isArray(body.docs)) {
    throw new Error(`expected a docs array, got ${JSON.stringify(body)}`)
  }
  return body.docs.map((doc) => {
    if (!isRecord(doc) || typeof doc.title !== 'string') {
      throw new Error(`expected a title, got ${JSON.stringify(doc)}`)
    }
    return doc.title
  })
}

const listQuery = (params: Record<string, string>) =>
  `/${postsSlug}?${new URLSearchParams({ depth: '0', limit: '10', ...params })}` as `/${string}`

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

  it('REST find accepts a JSON where object', async () => {
    const where = JSON.stringify({ title: { equals: 'REST API EXAMPLE' } })
    const result = await get(listQuery({ where }))
    expect(result.status, detail(result)).toBe(200)
    expect(titles(result.body)).toEqual(['REST API EXAMPLE'])
  })

  it('REST find accepts a sort field', async () => {
    const result = await get(listQuery({ sort: 'title' }))
    expect(result.status, detail(result)).toBe(200)
    expect(titles(result.body).length).toBeGreaterThan(0)
  })

  it('REST global read works', async () => {
    const result = await get(`/globals/${settingsSlug}?depth=0`)
    expect(result.status, detail(result)).toBe(200)
  })
})

describe('bug', () => {
  const titlesWhere = { title: { in: ['Alpha', 'Zulu'] } }
  let defaultTitles: string[]
  let titleOrder: string[]

  beforeAll(async () => {
    await payload.create({
      collection: postsSlug,
      data: { title: 'Alpha' },
      overrideAccess: true,
    })
    await payload.create({
      collection: postsSlug,
      data: { title: 'Zulu' },
      overrideAccess: true,
    })

    const byDefault = await payload.find({
      collection: postsSlug,
      depth: 0,
      overrideAccess: true,
      where: titlesWhere,
    })
    const byTitle = await payload.find({
      collection: postsSlug,
      depth: 0,
      overrideAccess: true,
      sort: 'title',
      where: titlesWhere,
    })
    defaultTitles = byDefault.docs.map((doc) => doc.title ?? '')
    titleOrder = byTitle.docs.map((doc) => doc.title ?? '')
    expect(defaultTitles).toHaveLength(2)
    expect(titleOrder).toEqual(['Alpha', 'Zulu'])
    expect(defaultTitles).not.toEqual(titleOrder)
  })

  describe('where', () => {
    it.each(['"', '{', '{"title":', 'not json'])(
      'answers where=%j with a public 400',
      async (where) => {
        const result = await get(listQuery({ where }))
        expectPublic400(result, 'where')
      },
    )

    it.each(['1', '"text"', 'null', '[]', 'true'])(
      'answers where=%s (valid JSON, not an object) with a public 400',
      async (where) => {
        const result = await get(listQuery({ where }))
        expectPublic400(result, 'where')
      },
    )
  })

  describe('data', () => {
    it.each(['"', '{', 'not json'])(
      'answers data=%j on the collection with a public 400',
      async (data) => {
        const result = await get(listQuery({ data }))
        expectPublic400(result, 'data')
      },
    )

    it.each(['"', '{', 'not json'])(
      'answers data=%j on the global with a public 400',
      async (data) => {
        const result = await get(
          `/globals/${settingsSlug}?${new URLSearchParams({ data })}` as `/${string}`,
        )
        expectPublic400(result, 'data')
      },
    )
  })

  describe('sort', () => {
    const where = JSON.stringify(titlesWhere)

    it.each(['', '-', ','])('drops sort=%j and uses the default sort', async (sort) => {
      const result = await get(listQuery({ sort, where }))
      expect(result.status, detail(result)).toBe(200)
      expect(titles(result.body)).toEqual(defaultTitles)
    })

    it.each(['title,,', 'title,,-', ',title'])(
      'drops empty segments in sort=%j and keeps the real fields',
      async (sort) => {
        const result = await get(listQuery({ sort, where }))
        expect(result.status, detail(result)).toBe(200)
        expect(titles(result.body)).toEqual(titleOrder)
      },
    )
  })
})
