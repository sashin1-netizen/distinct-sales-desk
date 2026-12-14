import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as composio from '../lib/composio.js'

const r = Router()
r.use(requireAuth)

r.get('/composio/status', (req, res) => {
  res.json(composio.getApiKeyInfo())
})

r.get('/composio/accounts', async (req, res) => {
  if (!composio.isConfigured()) return res.status(400).json({ error: 'COMPOSIO_API_KEY not configured' })
  try {
    const accounts = await composio.listConnectedAccounts()
    res.json(accounts)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.get('/composio/toolkits', async (req, res) => {
  if (!composio.isConfigured()) return res.status(400).json({ error: 'COMPOSIO_API_KEY not configured' })
  try {
    const toolkits = await composio.listToolkits()
    res.json(toolkits)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/composio/session', async (req, res) => {
  if (!composio.isConfigured()) return res.status(400).json({ error: 'COMPOSIO_API_KEY not configured' })
  const { userId = 'default' } = req.body || {}
  try {
    const session = await composio.createSession(userId)
    res.json(session)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/composio/execute', async (req, res) => {
  if (!composio.isConfigured()) return res.status(400).json({ error: 'COMPOSIO_API_KEY not configured' })
  const { sessionId, toolSlug, args } = req.body || {}
  if (!sessionId || !toolSlug) return res.status(400).json({ error: 'sessionId and toolSlug required' })
  try {
    const result = await composio.executeTool(sessionId, toolSlug, args || {})
    res.json(result)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/composio/search', async (req, res) => {
  if (!composio.isConfigured()) return res.status(400).json({ error: 'COMPOSIO_API_KEY not configured' })
  const { sessionId, queries } = req.body || {}
  if (!sessionId) return res.status(400).json({ error: 'sessionId required' })
  try {
    const result = await composio.searchTools(sessionId, queries || [])
    res.json(result)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/composio/connect', async (req, res) => {
  if (!composio.isConfigured()) return res.status(400).json({ error: 'COMPOSIO_API_KEY not configured' })
  const { sessionId, toolkit } = req.body || {}
  if (!sessionId || !toolkit) return res.status(400).json({ error: 'sessionId and toolkit required' })
  try {
    const result = await composio.connectApp(sessionId, toolkit)
    res.json(result)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

export default r
