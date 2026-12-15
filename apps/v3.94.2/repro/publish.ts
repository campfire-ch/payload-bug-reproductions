import type { Payload } from 'payload'

import { postsSlug } from './collections/Posts'

// The Local API calls the admin makes in this version (@payloadcms/ui elements/PublishButton).
// Payload 3 copy: "Publish in <locale>" sends `publishSpecificLocale`.

export const saveDraft = (payload: Payload, locale: 'de' | 'en', title: string) =>
  payload.create({
    collection: postsSlug,
    data: { _status: 'draft', title },
    draft: true,
    locale,
    overrideAccess: true,
  })

export const publishLocale = (payload: Payload, id: string, locale: 'de' | 'en', title?: string) =>
  payload.update({
    collection: postsSlug,
    data: { _status: 'published', ...(title && { title }) },
    id,
    locale,
    overrideAccess: true,
    publishSpecificLocale: locale,
  })
