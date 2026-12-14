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

import fs from 'fs'
import path from 'path'

import { localizedStatusPostsSlug } from './collections/LocalizedStatusPosts'
import { postsSlug } from './collections/Posts'
import { RESTClient } from './helpers/restClient'
import { publishAllLocales, publishOneLocale, type Slug } from './publish'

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

describe('bug', () => {
  // Control from the report: the main "Publish changes" button (all locales).
  it.each(collections)('%s: publishing all locales leaves no unpublished version', async (slug) => {
    const id = await createDraft(slug)
    await publishAllLocales(payload, slug, id)
    await dumpVersions(slug, id, 'all-locales')
    expect(await adminState(slug, id)).toEqual({
      draftStatus: 'published',
      hasPublishedDoc: true,
      unpublishedVersionCount: 0,
    })
  })

  // Admin: create, Save Draft, then "Publish in en" from the chevron next to "Publish changes", reload.
  // Expected: status "Published", "Publish changes" disabled.
  // Bug: a leftover snapshot version is newer than the published document, so the admin counts
  // one unpublished version and shows "Changed — Revert to published".
  it.each(collections)(
    '%s: publishing one locale of a new draft leaves no unpublished version',
    async (slug) => {
      const id = await createDraft(slug)
      await publishOneLocale(payload, slug, id)
      await dumpVersions(slug, id, 'one-locale')
      expect(await adminState(slug, id)).toEqual({
        draftStatus: 'published',
        hasPublishedDoc: true,
        unpublishedVersionCount: 0,
      })
    },
  )
})

// ---------------------------------------------------------------------------------------------

const collections: Slug[] = [postsSlug, localizedStatusPostsSlug]

async function createDraft(slug: Slug): Promise<string> {
  const doc = await payload.create({
    collection: slug,
    data: { _status: 'draft', title: 'Hello' },
    draft: true,
    locale: 'en',
    overrideAccess: true,
  })
  return String(doc.id)
}

// What the edit view computes after a reload, for locale en: same queries as
// getVersions() in @payloadcms/next (views/Document/getVersions.ts).
async function adminState(slug: Slug, id: string) {
  const doc = await payload.findByID({
    collection: slug,
    depth: 0,
    draft: true,
    id,
    locale: 'en',
    overrideAccess: true,
  })
  const publishedDoc =
    doc._status === 'published'
      ? doc
      : (
          await payload.find({
            collection: slug,
            depth: 0,
            limit: 1,
            locale: 'en',
            overrideAccess: true,
            pagination: false,
            where: { and: [{ _status: { equals: 'published' } }, { id: { equals: id } }] },
          })
        ).docs[0]
  let unpublishedVersionCount = 0
  if (publishedDoc?.updatedAt) {
    ;({ totalDocs: unpublishedVersionCount } = await payload.countVersions({
      collection: slug,
      locale: 'en',
      overrideAccess: true,
      where: {
        and: [
          { parent: { equals: id } },
          { 'version._status': { equals: 'draft' } },
          { updatedAt: { greater_than: publishedDoc.updatedAt } },
        ],
      },
    }))
  }
  return {
    draftStatus: doc._status,
    hasPublishedDoc: Boolean(publishedDoc),
    unpublishedVersionCount,
  }
}

// Evidence for the bug report: every version row of the document, oldest first.
async function dumpVersions(slug: Slug, id: string, name: string) {
  const { docs } = await payload.findVersions({
    collection: slug,
    depth: 0,
    locale: 'en',
    overrideAccess: true,
    sort: 'createdAt',
    where: { parent: { equals: id } },
  })
  const rows = docs.map((v) => {
    const extra = v as { latest?: boolean; snapshot?: boolean }
    return {
      docUpdatedAt: v.version.updatedAt,
      latest: extra.latest,
      rowUpdatedAt: v.updatedAt,
      snapshot: extra.snapshot,
      status: v.version._status,
    }
  })
  fs.mkdirSync('.matrix', { recursive: true })
  fs.writeFileSync(
    path.join('.matrix', `versions-${slug}-${name}.json`),
    JSON.stringify(rows, null, 2),
  )
}
