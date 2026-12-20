import { registerBanking } from './banking.ts'
import { registerJournal } from './journal.ts'
import { journalStore } from '../../../packages/db-sqlite/src/journal.ts'
import { registerAccounts } from './accounts.ts'
import { accountStore } from '../../../packages/db-sqlite/src/accounts.ts'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import express from 'express'
import { betterAuth } from 'better-auth'
import { hashPassword } from 'better-auth/crypto'
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node'
import { z } from 'zod'
import { openMigratedDatabase } from '../../../packages/db-sqlite/src/migrate.ts'
import { setupStore } from '../../../packages/db-sqlite/src/setup.ts'
import { identityStore } from '../../../packages/db-sqlite/src/identity.ts'

function localSecret() {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET
  try {
    writeFileSync('.freebooks-secret', randomBytes(48).toString('hex'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  return readFileSync('.freebooks-secret', 'utf8').trim()
}

const port = Number(process.env.PORT ?? 3000)
const origin = 'http://127.0.0.1:' + port
const { db } = openMigratedDatabase(process.env.FREEBOOKS_DB ?? 'freebooks.sqlite')
const identity = identityStore(db)
const auth = betterAuth({
  database: db,
  secret: localSecret(),
  baseURL: origin,
  emailAndPassword: { enabled: true, disableSignUp: true },
  rateLimit: { enabled: true },
  advanced: { ipAddress: { ipAddressHeaders: ['x-freebooks-peer'] } },
})
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  if (req.headers.host !== new URL(origin).host) return res.sendStatus(403)
  next()
})
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  req.headers['x-freebooks-peer'] = req.socket.remoteAddress
  if (req.method === 'POST' && (req.headers.origin !== origin || !req.is('application/json'))) {
    return res.sendStatus(403)
  }
  next()
})
app.post(['/api/auth/sign-in/email', '/api/auth/sign-out', '/api/auth/change-password'], toNodeHandler(auth))
app.use('/api/organizations/:organizationId/banking', express.json({ limit: '4mb' }))
app.use('/api', express.json({ limit: '4kb' }))
const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
})
const setup = credentials.extend({ name: z.string().trim().min(1).max(100) })
const recovery = credentials.extend({ code: z.string().trim().length(32) })
const digest = (code: string) => createHash('sha256').update(code).digest('hex')

app.get('/api/setup', (_req, res) => res.json({ required: identity.needsSetup() }))
app.post('/api/setup', async (req, res) => {
  const parsed = setup.safeParse(req.body)
  if (!parsed.success) return res.sendStatus(400)
  if (!identity.needsSetup()) return res.sendStatus(409)
  const { name, email, password } = parsed.data
  const code = randomBytes(24).toString('base64url')
  if (!identity.createOwner(name, email, await hashPassword(password), digest(code))) return res.sendStatus(409)
  res.status(201).json({ code })
})
app.post('/api/recover', async (req, res) => {
  const parsed = recovery.safeParse(req.body)
  if (!parsed.success) return res.sendStatus(400)
  const { email, password, code } = parsed.data
  res.sendStatus(identity.recover(email, digest(code), await hashPassword(password)) ? 204 : 400)
})
const businessSetup = setupStore(db)
const accounts = accountStore(db)
const currencies = Intl.supportedValuesOf('currency')
const setupCommand = z.discriminatedUnion('step', [
  z.object({
    step: z.literal('organization'),
    business: z.object({
      name: z.string().trim().min(1).max(150),
      currency: z.string().refine(value => currencies.includes(value)),
      timezone: z.string().min(1).max(100).refine(timeZone => {
        try {
          return !/^[+-]/.test(timeZone) && Boolean(new Intl.DateTimeFormat('en', { timeZone }))
        } catch {
          return false
        }
      }),
      month: z.number().int().min(1).max(12),
      basis: z.enum(['cash', 'accrual']).default('cash'),
    }),
  }),
  z.object({ step: z.literal('chart'), id: z.uuid() }),
])
app.post('/api/first-run', async (req, res) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (!session) return res.sendStatus(401)
  const command = setupCommand.safeParse(req.body)
  if (!command.success) return res.sendStatus(400)
  res.sendStatus(businessSetup.advance(session.user.id, command.data))
})
app.get('/api/me', async (req, res) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (!session) return res.sendStatus(401)
  const { name, email } = session.user
  res.json({ name, email, organizationId: accounts.initialOrganization(session.user.id), setup: businessSetup.read(session.user.id) })
})
app.use('/api/organizations', async (req, res, next) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (!session) return res.sendStatus(401)
  res.locals.userId = session.user.id
  next()
})
await registerAccounts(app, accounts)
await registerJournal(app, journalStore(db))
await registerBanking(app, db)
app.use('/api', (_req, res) => res.sendStatus(404))
const errors: express.ErrorRequestHandler = (error, _req, res, _next) => {
  res.sendStatus(error.status === 400 ? 400 : 500)
}
app.use(errors)

const root = resolve('apps/web')
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    root,
    server: { middlewareMode: true, hmr: false, fs: { allow: [root, resolve('packages/shared/src'), resolve('packages/banking/src/link.ts'), resolve('node_modules')] } },
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static(resolve(root, 'dist')))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(root, 'dist/index.html')))
}
app.listen(port, '127.0.0.1', (error) => {
  if (error) throw error
  console.log('FreeBooks ' + origin)
})
