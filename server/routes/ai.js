import { Router } from 'express'
import { validateBody, schemas } from '../middleware/validate.js'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { chat, getConfig, setConfig, testConnection, verifyGenuine, healthCheck, getStatus } from '../lib/ai.js'
import { getSystemPrompt } from '../lib/businessKnowledge.js'

const r = Router()
r.use(requireAuth)

r.get('/ai/config', (req, res) => res.json(getConfig()))
r.post('/ai/config', validateBody(schemas.aiConfig), (req, res) => { setConfig(req.body || {}); res.json(getConfig()) })
r.post('/ai/test', async (req, res) => {
  const { provider } = req.body || {}
  const result = await testConnection(provider || getConfig().provider || 'gemini')
  res.json(result)
})
r.get('/ai/usage', (req, res) => {
  const rows = db.prepare("SELECT provider,model,feature,COUNT(*) count, SUM(tokens) tokens FROM ai_usage GROUP BY provider,model,feature").all()
  const today = db.prepare("SELECT COUNT(*) c FROM ai_usage WHERE date(created_at)=date('now')").get().c
  res.json({ rows, today, dailyLimit: getConfig().dailyLimit })
})
r.post('/ai/verify', async (req, res) => {
  const result = await verifyGenuine(req.body?.provider || getConfig().provider)
  res.json(result)
})
r.get('/ai/status', (req, res) => {
  const cfg = getConfig()
  const hasKey = cfg.hasKey
  const mode = cfg.mode
  res.json({ mode, provider: cfg.provider, model: cfg.model, hasKey, dailyLimit: cfg.dailyLimit, today: db.prepare("SELECT COUNT(*) c FROM ai_usage WHERE date(created_at)=date('now')").get().c, runtime: getStatus() })
})

r.get('/ai/health', async (req, res) => {
  const h = await healthCheck()
  res.json(h)
})

// AI Call Coach
r.post('/ai/coach', async (req, res) => {
  const { prospect_text, company_id } = req.body || {}
  if (!prospect_text) return res.status(400).json({ error: 'prospect_text required' })
  let companyCtx = ''
  if (company_id) {
    const c = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id)
    if (c) companyCtx = `Firm: ${c.name}. Location: ${c.location||'unknown'}. Traffic light: ${c.traffic_light}. Previous outcome: ${c.last_outcome||'none'}. Growth signals: ${c.growth_signals||'none'}.`
  }
  const messages = [
    { role: 'system', content: getSystemPrompt('coach') },
    { role: 'user', content: `A prospect just said: "${prospect_text}".\n${companyCtx}\n\nReturn JSON with keys: what_they_mean, likely_objection_or_signal, best_response, next_question, case_study (or null), listen_for, recommended_outcome, continue_discovery (true/false).` }
  ]
  const result = await chat({ messages, feature: 'coach', maxTokens: 500 })
  if (result.ok) {
    let parsed = null
    try { parsed = JSON.parse(result.text) } catch { parsed = { raw: result.text } }
    return res.json({ ...parsed, source: 'ai', provider: result.provider, model: result.model })
  }
  // fallback: rule-based
  const { default: _ } = await import('./coach.js').catch(()=>({}))
  // reuse local analyse by importing coach route module's function? We'll just inline a simple fallback
  res.json({ what_they_mean: 'Rule-based fallback: no AI available.', likely_objection_or_signal: 'Unknown', best_response: 'I hear you. Can you tell me more?', next_question: 'What would a good month look like for you?', case_study: null, listen_for: 'Interest level', recommended_outcome: 'Continue discovery', continue_discovery: true, source: 'rule-based', error: result.error })
})

// AI Email Assistant
r.post('/ai/email', async (req, res) => {
  const { company_id, context } = req.body || {}
  const c = company_id ? db.prepare('SELECT * FROM companies WHERE id=?').get(company_id) : null
  const contact = c ? db.prepare('SELECT * FROM contacts WHERE company_id=? AND is_primary=1').get(c.id) : null
  const messages = [
    { role: 'system', content: getSystemPrompt('email') },
    { role: 'user', content: `Draft a follow-up email.\nFirm: ${c?.name||'Unknown'}\nContact: ${contact?.name||'Unknown'} (${contact?.title||''})\nContext: ${context||'No prior conversation'}\nPrevious outcome: ${c?.last_outcome||'none'}\nGrowth signals: ${c?.growth_signals||'none'}\n\nReturn only the email body with a subject line at the top.` }
  ]
  const result = await chat({ messages, feature: 'email', maxTokens: 400 })
  if (result.ok) return res.json({ text: result.text, source: 'ai', provider: result.provider, model: result.model })
  res.json({ text: 'AI unavailable. Rule-based fallback: Hi [name], following up on our conversation...', source: 'rule-based', error: result.error })
})

// AI Daily Assistant
r.post('/ai/daily', async (req, res) => {
  const { question } = req.body || {}
  if (!question) return res.status(400).json({ error: 'question required' })
  // gather data snapshot
  const total = db.prepare('SELECT COUNT(*) c FROM companies').get().c
  const green = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Green'").get().c
  const amber = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Amber'").get().c
  const red = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Red'").get().c
  const openFu = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open'").get().c
  const overdue = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open' AND agreed_date < date('now')").get().c
  const callsToday = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=date('now')").get().c
  const suspects = db.prepare('SELECT COUNT(*) c FROM qualified_suspects').get().c
  const data = `Companies: ${total} (Green ${green}, Amber ${amber}, Red ${red}). Open follow-ups: ${openFu}, overdue: ${overdue}. Calls today: ${callsToday}. Qualified suspects: ${suspects}.`
  const messages = [
    { role: 'system', content: getSystemPrompt('daily') },
    { role: 'user', content: `Data: ${data}\n\nQuestion: ${question}` }
  ]
  const result = await chat({ messages, feature: 'daily', maxTokens: 300 })
  if (result.ok) return res.json({ text: result.text, source: 'ai', provider: result.provider, model: result.model })
  res.json({ text: 'AI unavailable. Rule-based fallback: ' + data, source: 'rule-based', error: result.error })
})

// AI Call Prep
r.post('/ai/callprep', async (req, res) => {
  const { company_id } = req.body || {}
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id)
  if (!c) return res.status(404).json({ error: 'not found' })
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(c.id)
  const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC LIMIT 5').all(c.id)
  const signals = db.prepare('SELECT * FROM buying_signals WHERE company_id=?').all(c.id)
  const primary = contacts.find(x=>x.is_primary) || contacts[0]
  const hist = calls.map(x=>`${x.date}: ${x.outcome||''} ${x.discussed||''}`).join(' | ') || 'none'
  const sigs = signals.map(s=>s.description).join(' | ') || 'none'
  const messages = [
    { role: 'system', content: getSystemPrompt('callprep') },
    { role: 'user', content: `Prepare a call brief for:\nFirm: ${c.name}\nLocation: ${c.location||'unknown'}\nEmployees: ${c.employees||'unknown'}\nTraffic light: ${c.traffic_light}\nPrimary contact: ${primary?primary.name+' ('+primary.title+') phone '+ (primary.phone_direct||primary.phone_main||'none'):'none'}\nExisting agency: ${c.existing_agency||'unknown'}\nGrowth signals: ${c.growth_signals||'none'}\nCall history: ${hist}\nBuying signals: ${sigs}\n\nReturn sections: Company overview, Verified facts, Unverified/hypotheses, Missing info, Suggested opening, 3 talking points, 3 discovery questions, Likely objections, Relevant case study, Recommended next action.` }
  ]
  const result = await chat({ messages, feature: 'callprep', maxTokens: 700 })
  if (result.ok) return res.json({ text: result.text, source: 'ai', provider: result.provider, model: result.model })
  res.json({ text: 'AI unavailable. Rule-based fallback: review CRM record and previous calls.', source: 'rule-based', error: result.error })
})

export default r
