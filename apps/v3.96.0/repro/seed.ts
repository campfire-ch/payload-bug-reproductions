import type { Payload } from 'payload'

import { postsSlug } from './collections/Posts'
import { devUser } from './credentials'

// Always pass overrideAccess explicitly: Payload 4 no longer defaults it to true in the Local API.
// Mirrors the onInit of test/_community/config.ts: a dev user and example posts.
// Three posts, to show the bug with the admin panel's bulk edit (see README.md).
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
    // bulk edit processes the newest post first, so create them in reverse: doc 1 runs first
    for (const title of ['doc 3', 'doc 2', 'doc 1']) {
      await payload.create({
        collection: postsSlug,
        data: { title, text: 'original' },
        overrideAccess: true,
      })
    }
  }
}
