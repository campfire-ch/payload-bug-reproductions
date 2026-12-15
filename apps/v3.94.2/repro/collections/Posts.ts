import type { CollectionConfig } from 'payload'

export const postsSlug = 'posts'

export const failingTitle = 'failing doc'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// How many beforeDelete hooks run at the same time. The tests reset it before each bulk delete.
export const running = { current: 0, max: 0 }

export const Posts: CollectionConfig = {
  slug: postsSlug,
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
    },
  ],
  hooks: {
    afterDelete: [
      async ({ doc }) => {
        if (doc.title === failingTitle) {
          await wait(30)
          throw new Error('injected failure')
        }
      },
    ],
    beforeDelete: [
      async () => {
        running.current++
        running.max = Math.max(running.max, running.current)
        try {
          await wait(30)
        } finally {
          running.current--
        }
      },
    ],
  },
}
