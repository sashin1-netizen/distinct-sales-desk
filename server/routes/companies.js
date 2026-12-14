import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { validate, companySchema } from '../middleware/validate.js'

const r = Router()
r.use(requireAuth)

function audit(entity, id, action, before, after) {
  db.prepare('INSERT INTO audit_log (entity,entity_id,action,before_json,after_json) VALUES (?,?,?,?,?)')
    .run(entity, id, action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null)
}

r.get('/companies', (req, res) => {
  const q = (req.query.q || '').trim()
  const light = req.query.light
  const status = req.query.status
  const limit = Math.min(parseInt(req.query.limit || '200', 10), 1000)
  const offset = parseInt(req.query.offset || '0', 10)
  let sql = 'SELECT * FROM companies WHERE 1=1'
  const params = []
  if (q) { sql += ' AND (name LIKE ? OR location LIKE ? OR practice_areas LIKE ?)'; const like = '%' + q + '%'; params.push(like, like, like) }
  if (light) { sql += ' AND traffic_light=?'; params.push(light) }
  if (status) { sql += ' AND qualification_status=?'; params.push(status) }
  sql += ' ORDER BY updated_at DESC LIMIT ? OFFSET ?'
  params.push(limit, offset)
  const rows = db.prepare(sql).all(...params)
  const total = db.prepare('SELECT COUNT(*) c FROM companies').get().c
  res.json({ rows, total })
})

r.get('/companies/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.id)
  if (!c) return res.status(404).json({ error: 'not found' })
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(c.id)
  const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC').all(c.id)
  const followups = db.prepare('SELECT * FROM follow_ups WHERE company_id=? ORDER BY agreed_date').all(c.id)
  const objections = db.prepare('SELECT * FROM objections WHERE company_id=?').all(c.id)
  res.json({ company: c, contacts, calls, followups, objections })
})

r.post('/companies', validate(companySchema), (req, res) => {
  const b = req.body || {}
  if (!b.name) return res.status(400).json({ error: 'name required' })
  const info = db.prepare(`INSERT INTO companies (account_id,name,website,location,country,employees,employees_evidence,practice_areas,marketing_info,existing_agency,seo_info,ppc_info,website_info,recruitment_signals,growth_signals,source,last_verified,notes,touch_count,last_outcome,traffic_light,traffic_reason,next_action,follow_up_date,qualification_status,calling_restrictions,restriction_reason)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    b.account_id || null, b.name, b.website || null, b.location || null, b.country || 'United Kingdom',
    b.employees ?? null, b.employees_evidence || null, b.practice_areas || null, b.marketing_info || null,
    b.existing_agency || null, b.seo_info || null, b.ppc_info || null, b.website_info || null,
    b.recruitment_signals || null, b.growth_signals || null, b.source || null, b.last_verified || null,
    b.notes || null, b.touch_count ?? 0, b.last_outcome || null, b.traffic_light || 'Amber',
    b.traffic_reason || null, b.next_action || null, b.follow_up_date || null, b.qualification_status || 'Unqualified',
    b.calling_restrictions || null, b.restriction_reason || null)
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(info.lastInsertRowid)
  audit('company', c.id, 'create', null, c)
  res.json(c)
})

r.put('/companies/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'not found' })
  const b = req.body || {}
  const fields = ['account_id','name','website','location','country','employees','employees_evidence','practice_areas','marketing_info','existing_agency','seo_info','ppc_info','website_info','recruitment_signals','growth_signals','source','last_verified','notes','touch_count','last_outcome','traffic_light','traffic_reason','next_action','follow_up_date','qualification_status','calling_restrictions','restriction_reason']
  const sets = []
  const params = []
  for (const f of fields) {
    if (b[f] !== undefined) { sets.push(`${f}=?`); params.push(b[f]) }
  }
  sets.push("updated_at=datetime('now')")
  params.push(req.params.id)
  db.prepare(`UPDATE companies SET ${sets.join(',')} WHERE id=?`).run(...params)
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.id)
  audit('company', c.id, 'update', existing, c)
  res.json(c)
})

r.delete('/companies/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'not found' })
  db.prepare('DELETE FROM companies WHERE id=?').run(req.params.id)
  audit('company', existing.id, 'delete', existing, null)
  res.json({ ok: true })
})

// contacts
r.get('/companies/:id/contacts', (req, res) => {
  res.json(db.prepare('SELECT * FROM contacts WHERE company_id=?').all(req.params.id))
})
r.post('/companies/:id/contacts', (req, res) => {
  const b = req.body || {}
  if (!b.name) return res.status(400).json({ error: 'name required' })
  const info = db.prepare('INSERT INTO contacts (company_id,name,title,email,phone_direct,phone_main,department,is_primary,notes) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(req.params.id, b.name, b.title || null, b.email || null, b.phone_direct || null, b.phone_main || null, b.department || null, b.is_primary ? 1 : 0, b.notes || null)
  res.json(db.prepare('SELECT * FROM contacts WHERE id=?').get(info.lastInsertRowid))
})
r.put('/contacts/:id', (req, res) => {
  const b = req.body || {}
  const fields = ['name','title','email','phone_direct','phone_main','department','is_primary','notes']
  const sets = []; const params = []
  for (const f of fields) { if (b[f] !== undefined) { sets.push(`${f}=?`); params.push(f === 'is_primary' ? (b[f] ? 1 : 0) : b[f]) } }
  params.push(req.params.id)
  db.prepare(`UPDATE contacts SET ${sets.join(',')} WHERE id=?`).run(...params)
  res.json(db.prepare('SELECT * FROM contacts WHERE id=?').get(req.params.id))
})
r.delete('/contacts/:id', (req, res) => {
  db.prepare('DELETE FROM contacts WHERE id=?').run(req.params.id)
  res.json({ ok: true })
})

// dashboard stats
r.get('/stats', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) c FROM companies').get().c
  const green = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Green'").get().c
  const amber = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Amber'").get().c
  const red = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Red'").get().c
  const callsToday = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=date('now')").get().c
  const convos = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=date('now') AND outcome NOT IN ('No answer','Voicemail')").get().c
  const meetings = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=date('now') AND qualification='Meeting booked'").get().c
  const suspects = db.prepare("SELECT COUNT(*) c FROM qualified_suspects WHERE date(created_at)=date('now')").get().c
  const openFollowups = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open'").get().c
  const overdue = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open' AND agreed_date < date('now')").get().c
  const pendingResearch = db.prepare("SELECT COUNT(*) c FROM companies WHERE qualification_status='Unqualified'").get().c
  const allCalls = db.prepare('SELECT COUNT(*) c FROM call_logs').get().c
  const allConvos = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE outcome NOT IN ('No answer','Voicemail')").get().c
  const allMeetings = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE qualification='Meeting booked'").get().c
  const allSuspects = db.prepare('SELECT COUNT(*) c FROM qualified_suspects').get().c
  res.json({ total, green, amber, red, callsToday, convos, meetings, suspects, openFollowups, overdue, pendingResearch,
    allCalls, allConvos, allMeetings, allSuspects,
    callToConvo: allCalls ? +(allConvos/allCalls).toFixed(2) : 0,
    convoToMeeting: allConvos ? +(allMeetings/allConvos).toFixed(2) : 0,
    followupCompletion: db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Done'").get().c,
  })
})
export default r
