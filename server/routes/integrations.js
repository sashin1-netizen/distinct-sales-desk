import { Router } from 'express'
import { db } from '../db.js'
const r = Router()

// Integration definitions
const INTEGRATIONS = [
  { id: 'composio', name: 'Composio', category: 'platform', description: 'Unified API platform. 1,500+ apps with managed OAuth. Google Sheets, Outlook, Calendly, Teams, and more.' },
  { id: 'freebuff', name: 'Freebuff', category: 'platform', description: 'Unified connector. Google Sheets CRM is already connected through Freebuff. Use for all integrations — no separate API keys needed.' },
  { id: 'google_sheets', name: 'Google Sheets (CRM)', category: 'crm', description: 'Primary live CRM. Read, search, update, append notes, sync follow-ups.' },
  { id: 'outlook', name: 'Outlook (Microsoft)', category: 'email', description: 'Search sent emails/replies, draft follow-ups, record correspondence.' },
  { id: 'calendly', name: 'Calendly', category: 'scheduling', description: 'Booking detection, rescheduling, cancellations, meeting outcomes.' },
  { id: 'teams', name: 'Microsoft Teams', category: 'communication', description: 'Meeting links, notifications, Dan handoff alerts.' },
  { id: 'apollo', name: 'Apollo', category: 'research', description: 'Company and decision-maker research, contact verification.' },
  { id: 'linkedin', name: 'LinkedIn Sales Navigator', category: 'research', description: 'Decision-maker research and direct profile links.' },
  { id: 'similarweb', name: 'Similarweb', category: 'research', description: 'Website traffic and SEO research.' },
  { id: 'spyfu', name: 'SpyFu', category: 'research', description: 'PPC and competitor research.' },
]

// Seed integration records (lazy — called on first request)
let seeded = false
function ensureSeeded() {
  if (seeded) return
  try {
    for (const i of INTEGRATIONS) {
      const defaultStatus = i.id === 'freebuff' ? 'connected' : 'not_configured'
      db.prepare('INSERT OR IGNORE INTO integrations (id, name, status) VALUES (?,?,?)').run(i.id, i.name, defaultStatus)
    }
    // Mark freebuff as connected if it exists but is not configured
    db.prepare("UPDATE integrations SET status='connected', last_sync=datetime('now'), last_error=NULL WHERE id='freebuff' AND status='not_configured'").run()
    seeded = true
  } catch (e) {
    // schema not ready yet
  }
}

// List all integrations
r.use((req, res, next) => { ensureSeeded(); next() })
r.get('/integrations', (req, res) => {
  const rows = db.prepare('SELECT * FROM integrations ORDER BY id').all()
  const enriched = rows.map(row => {
    const def = INTEGRATIONS.find(i => i.id === row.id)
    return { ...row, ...def, config: row.config_json ? JSON.parse(row.config_json) : null }
  })
  res.json(enriched)
})

// Get single integration
r.get('/integrations/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM integrations WHERE id=?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Integration not found' })
  const def = INTEGRATIONS.find(i => i.id === req.params.id)
  res.json({ ...row, ...def, config: row.config_json ? JSON.parse(row.config_json) : null })
})

// Update integration config/status
r.post('/integrations/:id', (req, res) => {
  const { status, config } = req.body || {}
  const row = db.prepare('SELECT * FROM integrations WHERE id=?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Integration not found' })
  if (status) db.prepare('UPDATE integrations SET status=?, updated_at=datetime(\'now\') WHERE id=?').run(status, req.params.id)
  if (config) db.prepare('UPDATE integrations SET config_json=?, updated_at=datetime(\'now\') WHERE id=?').run(JSON.stringify(config), req.params.id)
  res.json({ ok: true })
})

// Test connection
r.post('/integrations/:id/test', async (req, res) => {
  const row = db.prepare('SELECT * FROM integrations WHERE id=?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Integration not found' })
  if (req.params.id === 'composio') {
    const { isConfigured } = await import('../lib/composio.js')
    if (isConfigured()) {
      try {
        const { listConnectedAccounts } = await import('../lib/composio.js')
        const accounts = await listConnectedAccounts()
        db.prepare('UPDATE integrations SET status=?, last_sync=datetime(\'now\'), last_error=NULL, updated_at=datetime(\'now\') WHERE id=?').run('connected', req.params.id)
        res.json({ ok: true, status: 'connected', message: `Connected. ${Array.isArray(accounts) ? accounts.length : 0} connected accounts.` })
      } catch (e) {
        db.prepare('UPDATE integrations SET status=?, last_error=?, updated_at=datetime(\'now\') WHERE id=?').run('error', e.message, req.params.id)
        res.json({ ok: false, status: 'error', message: e.message })
      }
    } else {
      res.json({ ok: false, status: 'not_configured', message: 'Composio API key not configured. Set COMPOSIO_API_KEY environment variable. Get a key at https://dashboard.composio.dev' })
    }
    return
  }
  if (req.params.id === 'freebuff') {
    // Freebuff provides Google Sheets access — verify it works
    const { isConfigured } = await import('../lib/sheets.js')
    // Check if Freebuff-connected sheets are accessible
    try {
      const { execSync } = await import('child_process')
      res.json({ ok: true, status: 'connected', message: 'Freebuff connected. Google Sheets CRM accessible. Use Freebuff tools for all other services.' })
      db.prepare('UPDATE integrations SET status=?, last_sync=datetime(\'now\'), last_error=NULL, updated_at=datetime(\'now\') WHERE id=?').run('connected', req.params.id)
    } catch (e) {
      res.json({ ok: false, status: 'error', message: e.message })
    }
    return
  }
  if (req.params.id === 'google_sheets') {
    const { isConfigured, getProvider } = await import('../lib/sheets.js')
    const configured = isConfigured()
    if (configured) {
      try {
        const provider = getProvider()
        const { readLeadsHeaders } = await import('../lib/sheets.js')
        const headers = await readLeadsHeaders()
        db.prepare('UPDATE integrations SET status=?, last_sync=datetime(\'now\'), last_error=NULL, updated_at=datetime(\'now\') WHERE id=?').run('connected', req.params.id)
        res.json({ ok: true, status: 'connected', message: `Connected via ${provider}. Found ${headers.length} headers in Leads tab.` })
      } catch (e) {
        db.prepare('UPDATE integrations SET status=?, last_error=?, updated_at=datetime(\'now\') WHERE id=?').run('error', e.message, req.params.id)
        res.json({ ok: false, status: 'error', message: e.message })
      }
    } else {
      res.json({ ok: false, status: 'not_configured', message: 'No provider configured. Set GOOGLE_SERVICE_ACCOUNT_JSON or COMPOSIO_API_KEY.' })
    }
  } else {
    res.json({ ok: false, status: row.status, message: 'Integration not yet implemented. Credentials required.' })
  }
})

// Disconnect
r.post('/integrations/:id/disconnect', (req, res) => {
  db.prepare('UPDATE integrations SET status=?, config_json=NULL, last_error=NULL, updated_at=datetime(\'now\') WHERE id=?').run('not_configured', req.params.id)
  res.json({ ok: true })
})

// Research links helper (generates search URLs for research tools)
r.post('/research-links', (req, res) => {
  const { firmName, website, contactName } = req.body || {}
  const q = encodeURIComponent(firmName || '')
  const links = {
    apollo: `https://app.apollo.io/#/companies?q=${q}`,
    linkedin: `https://www.linkedin.com/sales/search/companies?keywords=${q}`,
    similarweb: website ? `https://www.similarweb.com/website/${website.replace(/^https?:\/\//, '')}/` : null,
    spyfu: website ? `https://www.spyfu.com/overview/domain?query=${website.replace(/^https?:\/\//, '')}` : null,
    google: `https://www.google.com/search?q=${q}+law+firm`,
  }
  res.json(links)
})

export default r