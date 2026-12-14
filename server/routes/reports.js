import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
r.use(requireAuth)

r.get('/reports/daily', (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10)
  const calls = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=?").get(date).c
  const convos = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND outcome NOT IN ('No answer','Voicemail')").get(date).c
  const dm = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND who_answered IN ('Decision-maker','Marketing')").get(date).c
  const meetings = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND qualification='Meeting booked'").get(date).c
  const suspects = db.prepare("SELECT COUNT(*) c FROM qualified_suspects WHERE date(created_at)=?").get(date).c
  const emails = 0
  const recovered = db.prepare("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND outcome LIKE '%recovery%'").get(date).c
  const green = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Green'").get().c
  const amber = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Amber'").get().c
  const red = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Red'").get().c
  const openFu = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open'").get().c
  const overdue = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open' AND agreed_date < ?").get(date).c
  res.json({ date, calls, convos, dm, meetings, suspects, emails, recovered, green, amber, red, openFu, overdue })
})

r.get('/reports/endofday', (req, res) => {
  const date = new Date().toISOString().slice(0, 10)
  const d = (q) => db.prepare(q).get(date).c
  const calls = d("SELECT COUNT(*) c FROM call_logs WHERE date(date)=?")
  const convos = d("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND outcome NOT IN ('No answer','Voicemail')")
  const dm = d("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND who_answered IN ('Decision-maker','Marketing')")
  const meetings = d("SELECT COUNT(*) c FROM call_logs WHERE date(date)=? AND qualification='Meeting booked'")
  const suspects = d("SELECT COUNT(*) c FROM qualified_suspects WHERE date(created_at)=?")
  const green = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Green'").get().c
  const amber = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Amber'").get().c
  const red = db.prepare("SELECT COUNT(*) c FROM companies WHERE traffic_light='Red'").get().c
  const openFu = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE status='Open'").get().c
  const text = `End-of-day report — ${date}

Total calls: ${calls}
Conversations: ${convos}
Decision-makers reached: ${dm}
Meetings booked: ${meetings}
Qualified suspects: ${suspects}
Emails sent: 0
Existing leads recovered: 0
Green / Amber / Red: ${green} / ${amber} / ${red}
Outstanding follow-ups: ${openFu}

Manager-ready summary: ${calls} calls made, ${convos} conversations, ${dm} decision-makers reached, ${meetings} meetings booked, ${suspects} qualified suspects. ${openFu} follow-ups open.`
  res.json({ date, text, metrics: { calls, convos, dm, meetings, suspects, green, amber, red, openFu } })
})
r.get('/suspects', (req, res) => {
  const rows = db.prepare(`SELECT qs.*, c.name AS company_name FROM qualified_suspects qs JOIN companies c ON c.id=qs.company_id ORDER BY qs.created_at DESC`).all()
  res.json(rows.map(x => ({ ...x, summary: safeParse(x.summary) })))
})

r.get('/handoff/:suspectId', (req, res) => {
  const s = db.prepare(`SELECT qs.*, c.* FROM qualified_suspects qs JOIN companies c ON c.id=qs.company_id WHERE qs.id=?`).get(req.params.suspectId)
  if (!s) return res.status(404).json({ error: 'not found' })
  const contact = db.prepare('SELECT * FROM contacts WHERE company_id=? AND is_primary=1 LIMIT 1').get(s.company_id) || db.prepare('SELECT * FROM contacts WHERE company_id=? LIMIT 1').get(s.company_id)
  const summ = safeParse(s.summary) || {}
  const report = `QUALIFIED SUSPECT HANDOFF

Firm: ${s.name}
Decision-maker: ${contact ? contact.name + ' — ' + (contact.title || '') : 'Unknown'}
Contact details: ${contact ? [contact.email, contact.phone_direct, contact.phone_main].filter(Boolean).join(' | ') : 'None'}

What they said: ${summ.what_they_said || 'n/a'}
Current position: ${summ.current_position || 'n/a'}
Desired position: ${summ.growth_priorities || 'n/a'}
Identified gap: ${summ.buying_signals || 'n/a'}
Commercial impact: to be confirmed with Dan
Agency situation: ${s.existing_agency || 'Unknown'}
Relevant case study: see case study library
Recommended next step: ${summ.next_action || s.next_action || 'Follow up'}
`
  res.json({ suspect: s, contact, report })
})

function safeParse(s) { try { return JSON.parse(s) } catch { return null } }

export default r
