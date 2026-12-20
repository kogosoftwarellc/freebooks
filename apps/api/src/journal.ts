import type { Express, RequestHandler } from 'express'
import { initialize } from 'express-openapi'
import { z } from 'zod'
import { JournalError } from '../../../packages/accounting/src/journal.ts'
import { AccountError } from '../../../packages/db-sqlite/src/accounts.ts'
import type { journalStore } from '../../../packages/db-sqlite/src/journal.ts'
import { content } from './accounts.ts'

const line = z.strictObject({
  accountId: z.uuid(), side: z.enum(['debit','credit']), amountMinor: z.string().regex(/^[1-9][0-9]{0,18}$/),
})
const draft = z.strictObject({ description: z.string().trim().min(1).max(300), lines: z.array(line).min(2) })
const common = { key: z.string().trim().min(1).max(128), currency: z.string().length(3), date: z.iso.date() }
const command = z.union([
  z.strictObject({ ...common, action: z.literal('post'), entry: draft }),
  z.strictObject({ ...common, action: z.literal('correct'), originalId: z.uuid(),
    reason: z.string().trim().min(1).max(250), replacement: draft.optional() }),
])
const receipt = z.object({ entryId: z.uuid(), replacementId: z.uuid().nullable() })
const journal = z.object({
  exponent: z.number().int(), lockedThrough: z.string().nullable(),
  entries: z.array(z.object({
    id: z.string(), description: z.string(), date: z.string(), kind: z.string(), actor: z.string(),
    postedAt: z.string(), lines: z.array(line), originalId: z.string().nullable(), reason: z.string().nullable(),
    reversalId: z.string().nullable(), replacementId: z.string().nullable(), correctionReason: z.string().nullable(),
  })),
})

export async function registerJournal(app: Express, store: ReturnType<typeof journalStore>) {
  const handle: RequestHandler = (req, res) => {
    const org = String(req.params.organizationId)
    const user = res.locals.userId
    try {
      if (req.method !== 'POST') return res.json(journal.parse(store.read(user, org)))
      const parsed = command.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ message:'Check the date, description and journal lines.' })
      res.json(receipt.parse(store.write(user, org, parsed.data)))
    } catch (error) {
      if (error instanceof JournalError || error instanceof AccountError) {
        return res.status(error instanceof AccountError ? error.status : 400).json({ message:error.message })
      }
      throw error
    }
  }
  const errors = {
    400: {description:'Invalid journal request'}, 401: {description:'Authentication required'},
    403: {description:'Access denied'}, 404: {description:'Unknown entry'}, 409: {description:'Conflicting operation'},
  }
  await initialize({
    app, exposeApiDocs:false,
    apiDoc: { openapi:'3.0.3', info:{ title:'FreeBooks journal', version:'1.0.0' },
      paths: { '/api/organizations/{organizationId}/journal': {
        parameters:[{name:'organizationId', in:'path', required:true, schema:{type:'string',format:'uuid'}}],
        get:{ operationId:'readJournal', responses:{...errors,200:{description:'Journal history', content:content(journal)}} },
        post:{ operationId:'postJournal', requestBody:{required:true, content:content(command)},
          responses:{...errors,200:{description:'Posting receipt', content:content(receipt)}} },
      } },
    },
    operations:{readJournal:handle,postJournal:handle},
  })
}
