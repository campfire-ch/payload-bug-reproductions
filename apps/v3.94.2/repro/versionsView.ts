import type { Payload, Where } from 'payload'

import { postsSlug } from './collections/Posts'

// The queries the Versions view makes (@payloadcms/next views/Versions/index.ts).
// Payload 3 copy: with localization, snapshot versions are left out of both.
const notSnapshot: Where = { snapshot: { not_equals: true } }

const newest = async (payload: Payload, locale: 'de' | 'en', where: Where[]) => {
  const { docs } = await payload.findVersions({
    collection: postsSlug,
    depth: 0,
    draft: true,
    limit: 1,
    locale,
    overrideAccess: true,
    sort: '-updatedAt',
    where: { and: [...where, notSnapshot] },
  })
  return docs[0] ?? null
}

// `currentlyPublishedVersion`: fetchLatestVersion with status 'published'.
export const currentlyPublishedVersion = (payload: Payload, id: string, locale: 'de' | 'en') =>
  newest(payload, locale, [
    { parent: { equals: id } },
    { 'version._status': { equals: 'published' } },
  ])

// The first row of the versions list.
export const newestListedVersion = (payload: Payload, id: string, locale: 'de' | 'en') =>
  newest(payload, locale, [{ parent: { equals: id } }])
