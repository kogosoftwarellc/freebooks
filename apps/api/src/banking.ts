import { randomUUIDv7 } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Express, RequestHandler } from 'express'
import { initialize } from 'express-openapi'
import { request, response, type Command, type Result } from '../../../packages/shared/src/bank-api.ts'
import { AccountError } from '../../../packages/db-sqlite/src/accounts.ts'
import { bankReader } from '../../../packages/db-sqlite/src/bank-read.ts'
import { bankWriter } from '../../../packages/db-sqlite/src/bank-write.ts'
import { feedStore } from '../../../packages/db-sqlite/src/bank-feed.ts'
import { BankError, parseCSV } from '../../../packages/banking/src/csv.ts'
import { plaid } from '../../../packages/banking/src/plaid.ts'
import { content } from './accounts.ts'
export function banking(db: DatabaseSync, provider = plaid()) {
  const running = new Map<string, Promise<void>>()
  return async (user: string, org: string, c: Command): Promise<Result> => {
    const reader = bankReader(db, user, org, provider?.provider)
    if (c.action === 'list') return { page: reader.list(c.filter) }
    if (c.action === 'details') return { details: reader.details(c.id) }
    const writer = bankWriter(db, user, org)
    writer.access()
    switch (c.action) {
      case 'headers':
        return { headers: parseCSV(c.file)[0] }
      case 'preview':
        return { preview: reader.inspect(c.file, c.mapping) }
      case 'import':
      case 'create':
      case 'map':
        return { id: writer.save(c) }
      case 'review':
        return { results: writer.review(c) }
    }
    if (!provider) throw new BankError('Bank connection is not configured.')
    const feed = feedStore(db, user, org, provider.provider)
    if (c.action === 'link') return { token: await provider.link(user) }
    if (c.action === 'connect') {
      const id = randomUUIDv7()
      const data = await provider.exchange(c.token, id)
      feed.connect(id, data.external, data.credential)
      return { id }
    }
    const connection = feed.get(c.id)
    if (c.action === 'disconnect') {
      if (running.has(c.id)) throw new BankError('Wait for sync to finish.')
      await provider.disconnect(connection)
      feed.disconnect(c.id)
    } else {
      if (!running.has(c.id)) {
        const sync = provider
          .sync(connection, feed.exponent())
          .then((result) => feed.commit(connection, result))
          .catch((e) => {
            feed.failed(c.id)
            throw e
          })
          .finally(() => running.delete(c.id))
        running.set(c.id, sync)
      }
      await running.get(c.id)
    }
    return {}
  }
}
export async function registerBanking(app: Express, db: DatabaseSync) {
  const execute = banking(db)
  const handle: RequestHandler = async (req, res) => {
    const parsed = request.safeParse(req.method === 'GET' ? { action: 'list', filter: {} } : req.body)
    if (!parsed.success) return res.status(400).json({ message: 'Check the bank request fields.' })
    try {
      res.json(response.parse(await execute(res.locals.userId, String(req.params.organizationId), parsed.data)))
    } catch (e) {
      if (e instanceof BankError || e instanceof AccountError)
        return res.status(e instanceof AccountError ? e.status : 400).json({ message: e.message })
      res.sendStatus(500)
    }
  }
  await initialize({
    app,
    exposeApiDocs: false,
    apiDoc: {
      openapi: '3.0.3',
      info: { title: 'FreeBooks banking', version: '1.0.0' },
      paths: {
        '/api/organizations/{organizationId}/banking': {
          parameters: [
            { name: 'organizationId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          get: {
            operationId: 'listBankTransactions',
            responses: {
              200: { description: 'First page of unreviewed bank transactions', content: content(response.required({ page: true })) },
              401: { description: 'Sign in required' },
              403: { description: 'Access denied' },
            },
          },
          post: {
            operationId: 'banking',
            requestBody: { required: true, content: content(request) },
            responses: {
              200: { description: 'Bank operation result', content: content(response) },
              400: { description: 'Invalid request' },
              401: { description: 'Sign in required' },
              403: { description: 'Access denied' },
              404: { description: 'Unknown import' },
              409: { description: 'Conflict' },
              500: { description: 'Unavailable' },
            },
          },
        },
      },
    },
    operations: { banking: handle, listBankTransactions: handle },
  })
}
