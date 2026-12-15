import type { Payload } from 'payload'

import { postsSlug } from './collections/Posts'
import { devUser } from './credentials'

// Always pass overrideAccess explicitly: Payload 4 no longer defaults it to true in the Local API.
// Mirrors the onInit of test/_community/config.ts: a dev user and one example post.
export async function seed(payload: Payload): Promise<void> {
  const users = await payload.count({
    collection: 'users',
    where: { email: { equals: devUser.email } },
    overrideAccess: true,
  })
  if (!users.totalDocs) {
    await payload.create({ collection: 'users', data: { ...devUser } as any, overrideAccess: true })
  }

  const posts = await payload.count({ collection: postsSlug, overrideAccess: true })
  if (!posts.totalDocs) {
    await payload.create({
      collection: postsSlug,
      data: { title: 'example post' } as any,
      overrideAccess: true,
    })
  }
}
