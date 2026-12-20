import type { OpenAPIV3 } from 'openapi-types'
import type { Express, RequestHandler } from 'express'
import { initialize } from 'express-openapi'
import { z } from 'zod'
import { types } from '../../../packages/shared/src/accounts.ts'
import { AccountError, type accountStore } from '../../../packages/db-sqlite/src/accounts.ts'

const fields = z.strictObject({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(150),
  type: z.enum(types),
  parentId: z.uuid().nullable(),
})
const command = z.union([
  z.strictObject({ action: z.literal('create'), fields }),
  z.strictObject({ action: z.literal('edit'), id: z.uuid(), fields }),
  z.strictObject({ action: z.enum(['activate', 'deactivate', 'delete']), id: z.uuid() }),
])
export const booksResponse = z.object({
  id: z.uuid(), writable: z.boolean(),
  business: z.object({ name: z.string(), currency: z.string(), timezone: z.string(),
    basis: z.enum(['cash', 'accrual']), month: z.number().int() }),
  accounts: z.array(fields.extend({ id: z.uuid(), active: z.boolean(), posted: z.boolean(), starter: z.boolean() })),
  activity: z.array(z.object({ action: z.string(), label: z.string(), date: z.string() })),
})

function content(schema: z.ZodType) {
  return { 'application/json': { schema: z.toJSONSchema(schema, { target: 'openapi-3.0' }) as OpenAPIV3.SchemaObject } }
}

export async function registerAccounts(app: Express, store: ReturnType<typeof accountStore>, authenticate: RequestHandler) {
  const errors = {
    400: { description: 'Invalid request' }, 401: { description: 'Sign in required' },
    403: { description: 'Access denied' }, 404: { description: 'No such account' },
    409: { description: 'Account conflict' },
  }
  app.use('/api/organizations', authenticate)
  const handle: RequestHandler = (req, res) => {
    const org = String(req.params.organizationId)
    const user = res.locals.userId
    try {
      if (req.method === 'POST') {
        const parsed = command.safeParse(req.body)
        if (!parsed.success) return res.status(400).json({ message: 'Check the account details.' })
        store.write(user, org, parsed.data)
        return res.sendStatus(204)
      }
      res.json(booksResponse.parse(store.read(user, org)))
    } catch (error) {
      if (error instanceof AccountError) return res.status(error.status).json({ message: error.message })
      throw error
    }
  }
  await initialize({
    app, exposeApiDocs: false,
    apiDoc: {
      openapi: '3.0.3', info: { title: 'FreeBooks accounts', version: '1.0.0' },
      paths: {
        '/api/organizations/{organizationId}/accounts': {
          parameters: [{ name: 'organizationId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          get: { operationId: 'listAccounts', responses: {
            ...errors, 200: { description: 'Organization accounts', content: content(booksResponse) },
          } },
          post: { operationId: 'manageAccount', requestBody: { required: true, content: content(command) },
            responses: { ...errors, 204: { description: 'Change saved' } } },
        },
      },
    },
    operations: { listAccounts: handle, manageAccount: handle },
  })
}
