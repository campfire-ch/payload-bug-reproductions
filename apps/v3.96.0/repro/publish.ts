import type { Payload } from 'payload'

import { localizedStatusPostsSlug } from './collections/LocalizedStatusPosts'
import { postsSlug } from './collections/Posts'

// The Local API calls the admin's publish buttons make in this version
// (@payloadcms/ui elements/PublishButton). Payload 3 copy.
export type Slug = typeof localizedStatusPostsSlug | typeof postsSlug

// Main "Publish changes" button. With localizeStatus on, Payload 3 adds `publishAllLocales`.
export const publishAllLocales = (payload: Payload, slug: Slug, id: string) =>
  payload.update({
    collection: slug,
    data: { _status: 'published' },
    id,
    locale: 'en',
    overrideAccess: true,
    ...(slug === localizedStatusPostsSlug && { publishAllLocales: true }),
  })

// "Publish in en" from the chevron next to "Publish changes".
export const publishOneLocale = (payload: Payload, slug: Slug, id: string) =>
  payload.update({
    collection: slug,
    data: { _status: 'published' },
    id,
    locale: 'en',
    overrideAccess: true,
    publishSpecificLocale: 'en',
  })
