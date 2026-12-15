// Trimmed copy of test/__helpers/shared/NextRESTClient.ts from the Payload monorepo:
// calls the Next.js REST route handlers directly, no running server needed.
import type { SanitizedConfig } from 'payload'

import {
  REST_DELETE as createDELETE,
  REST_GET as createGET,
  REST_PATCH as createPATCH,
  REST_POST as createPOST,
} from '@payloadcms/next/routes'

import { devUser } from '../credentials'

type ValidPath = `/${string}`
type Handler = (
  request: Request,
  args: { params: Promise<{ slug: string[] }> },
) => Promise<Response>

export class RESTClient {
  private handlers: Record<'DELETE' | 'GET' | 'PATCH' | 'POST', Handler>
  private token?: string
  serverURL = `http://localhost:${process.env.PORT || 3000}`

  constructor(private config: SanitizedConfig) {
    if (config.serverURL) this.serverURL = config.serverURL
    this.handlers = {
      DELETE: createDELETE(config) as Handler,
      GET: createGET(config) as Handler,
      PATCH: createPATCH(config) as Handler,
      POST: createPOST(config) as Handler,
    }
  }

  private request(
    method: keyof RESTClient['handlers'],
    path: ValidPath,
    init: RequestInit & { auth?: boolean } = {},
  ) {
    const { auth, ...rest } = init
    const [slugs, query] = path.slice(1).split('?')
    const url = `${this.serverURL}${this.config.routes.api}/${slugs}${query ? `?${query}` : ''}`
    const headers = new Headers(rest.headers || {})
    if (!(rest.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (auth !== false && this.token) headers.set('Authorization', `JWT ${this.token}`)
    if (auth === false) headers.set('DisableAutologin', 'true')

    const request = new Request(url, { ...rest, headers, method })
    return this.handlers[method](request, { params: Promise.resolve({ slug: slugs.split('/') }) })
  }

  GET(path: ValidPath, init?: Omit<RequestInit, 'body'> & { auth?: boolean }) {
    return this.request('GET', path, init)
  }
  POST(path: ValidPath, init?: RequestInit & { auth?: boolean }) {
    return this.request('POST', path, init)
  }
  PATCH(path: ValidPath, init?: RequestInit & { auth?: boolean }) {
    return this.request('PATCH', path, init)
  }
  DELETE(path: ValidPath, init?: RequestInit & { auth?: boolean }) {
    return this.request('DELETE', path, init)
  }

  async login(credentials = devUser, slug = 'users') {
    const res = await this.POST(`/${slug}/login`, { body: JSON.stringify(credentials) })
    const data = await res.json()
    this.token = data.token
    return data
  }
}
