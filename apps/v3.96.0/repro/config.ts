import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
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
    collections: [Users, Media],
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
    sharp,
    plugins: [],
  }),
)
