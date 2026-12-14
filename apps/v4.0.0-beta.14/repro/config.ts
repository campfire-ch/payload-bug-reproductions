import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { sharpTransformer } from '@payloadcms/transformer-sharp'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { devUser } from './credentials'
import { applyRepro } from './repro.config'
import { seed } from './seed'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig(
  applyRepro({
    admin: {
      user: Users.slug,
      // like Payload's test suite: no login needed in the admin panel
      autoLogin: { email: devUser.email, password: devUser.password },
      importMap: {
        baseDir: path.resolve(dirname),
      },
    },
    collections: [Users, Media, Folders, Tags],
    editor: lexicalEditor(),
    onInit: seed,
    secret: process.env.PAYLOAD_SECRET || 'payload-repro-secret',
    typescript: {
      outputFile: path.resolve(dirname, 'payload-types.ts'),
    },
    db: mongooseAdapter({
      ensureIndexes: true,
      url: process.env.DATABASE_URL || '',
    }),
    localization: {
      locales: [{ code: 'en', label: 'English' }],
      fallback: true,
      defaultLocale: 'en',
    },
    plugins: [mcpPlugin({})],
    upload: {
      transformers: [sharpTransformer()],
    },
  }),
)
