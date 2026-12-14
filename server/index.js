import express from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { db, initSchema, seedDefaults } from './db.js'
import authRoutes from './routes/auth.js'
import companyRoutes from './routes/companies.js'
import callRoutes from './routes/calls.js'
import followupRoutes from './routes/followups.js'
import caseRoutes from './routes/cases.js'
import kbRoutes from './routes/knowledge.js'
import reportRoutes from './routes/reports.js'
import importRoutes from './routes/importexport.js'
import recoveryRoutes from './routes/recovery.js'
import nextBestRoutes from './routes/nextbest.js'
import coachRoutes from './routes/coach.js'
import signalsRoutes from './routes/signals.js'
import aiRoutes from './routes/ai.js'
import integrationRoutes from './routes/integrations.js'
import composioRoutes from './routes/composio.js'
import clearanceRoutes from './routes/clearance.js'
import rulesRoutes from './routes/rules.js'
import callingRoutes from './routes/calling.js'
import researchRoutes from './routes/research.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
initSchema()
seedDefaults()

const app = express()
const corsOrigin = process.env.CORS_ORIGIN || '*'
app.use(cors({ origin: corsOrigin === '*' ? true : corsOrigin.split(','), credentials: true }))
app.use(express.json({ limit: '20mb' }))

// Rate limiting
if (process.env.NODE_ENV !== 'test') {
  const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false })
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false })
  app.use('/api', apiLimiter)
  app.use('/api/login', authLimiter)
  app.use('/api/change-password', authLimiter)
}

app.use('/api', authRoutes)
app.use('/api', companyRoutes)
app.use('/api', callRoutes)
app.use('/api', followupRoutes)
app.use('/api', caseRoutes)
app.use('/api', kbRoutes)
app.use('/api', reportRoutes)
app.use('/api', importRoutes)
app.use('/api', recoveryRoutes)
app.use('/api', nextBestRoutes)
app.use('/api', coachRoutes)
app.use('/api', signalsRoutes)
app.use('/api', aiRoutes)
app.use('/api', integrationRoutes)
app.use('/api', composioRoutes)
app.use('/api', clearanceRoutes)
app.use('/api', rulesRoutes)
app.use('/api', callingRoutes)
app.use('/api', researchRoutes)

// serve client build in production
const clientDist = join(__dirname, '..', 'client', 'dist')
app.use(express.static(clientDist))
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next()
  res.sendFile(join(clientDist, 'index.html'), err => { if (err) next() })
})

const PORT = process.env.PORT || 3003
const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMainModule || process.env.NODE_ENV !== 'test') {
  app.listen(PORT, '0.0.0.0', () => console.log('Server on', PORT))
}
if (process.env.NODE_ENV !== 'test') {
  // scheduled backup every 6 hours
  setInterval(async () => {
    try {
      db.pragma('wal_checkpoint(TRUNCATE)')
      const ts = new Date().toISOString().replace(/[:.]/g, '-')
      const dest = join(process.cwd(), 'data', `desk.backup-${ts}.db`)
      await db.backup(dest)
      console.log('Scheduled backup created:', dest)
    } catch (e) {
      console.error('Scheduled backup failed:', e.message)
    }
  }, 6 * 60 * 60 * 1000)
}
export default app
