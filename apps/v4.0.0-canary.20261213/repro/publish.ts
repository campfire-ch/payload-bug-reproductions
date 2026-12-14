import type { Payload } from 'payload'

import { localizedStatusPostsSlug } from './collections/LocalizedStatusPosts'
import { postsSlug } from './collections/Posts'

// The Local API calls the admin's publish buttons make in this version
// (@payloadcms/ui elements/PublishButton). Payload 4 copy: `publishSpecificLocale` no longer exists;
// publishing with a locale publishes that locale only, `publishAllLocales` publishes them all.
export type Slug = typeof localizedStatusPostsSlug | typeof postsSlug

// Main "Publish all locales" button (localizeStatus is always on in Payload 4).
export const publishAllLocales = (payload: Payload, slug: Slug, id: string) =>
  payload.update({
    collection: slug,
    data: { _status: 'published' },
    id,
    locale: 'en',
    overrideAccess: true,
    publishAllLocales: true,
  })

// "Publish in en".
export const publishOneLocale = (payload: Payload, slug: Slug, id: string) =>
  payload.update({
    collection: slug,
    data: { _status: 'published' },
    id,
    locale: 'en',
    overrideAccess: true,
  })
