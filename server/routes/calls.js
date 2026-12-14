import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { validate, callSchema } from '../middleware/validate.js'

const r = Router()
r.use(requireAuth)

r.get('/calls', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '100', 10), 500)
  const rows = db.prepare(`SELECT cl.*, c.name AS company_name FROM call_logs cl JOIN companies c ON c.id=cl.company_id ORDER BY cl.date DESC LIMIT ?`).all(limit)
  res.json(rows)
})

r.post('/calls', validate(callSchema), (req, res) => {
  const b = req.body || {}
  if (!b.company_id || !b.date) return res.status(400).json({ error: 'company_id and date required' })
  const info = db.prepare(`INSERT INTO call_logs (company_id,contact_id,date,outcome,who_answered,discussed,objections,growth_priorities,marketing_situation,buying_signals,qualification,next_action,follow_up_date,touch_count_after)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    b.company_id, b.contact_id || null, b.date, b.outcome || null, b.who_answered || null, b.discussed || null,
    b.objections || null, b.growth_priorities || null, b.marketing_situation || null, b.buying_signals || null,
    b.qualification || null, b.next_action || null, b.follow_up_date || null, b.touch_count_after ?? null)
  // update company
  const company = db.prepare('SELECT * FROM companies WHERE id=?').get(b.company_id)
  const updates = {}
  if (b.touch_count_after != null) updates.touch_count = b.touch_count_after
  if (b.outcome) updates.last_outcome = b.outcome
  if (b.next_action) updates.next_action = b.next_action
  if (b.follow_up_date) updates.follow_up_date = b.follow_up_date
  if (b.qualification) {
    if (b.qualification === 'Meeting booked') updates.traffic_light = 'Green'
    else if (b.qualification === 'Qualified suspect') updates.traffic_light = 'Amber'
    else if (b.qualification === 'Opt-out' || b.qualification === 'No opportunity') updates.traffic_light = 'Red'
    updates.qualification_status = b.qualification
  }
  const sets = []; const params = []
  for (const k of Object.keys(updates)) { sets.push(`${k}=?`); params.push(updates[k]) }
  if (sets.length) { sets.push("updated_at=datetime('now')"); params.push(b.company_id); db.prepare(`UPDATE companies SET ${sets.join(',')} WHERE id=?`).run(...params) }
  // create follow-up if date given
  if (b.follow_up_date) {
    db.prepare('INSERT INTO follow_ups (company_id,contact_id,reason,agreed_date,next_action,priority) VALUES (?,?,?,?,?,?)')
      .run(b.company_id, b.contact_id || null, b.outcome || 'Call follow-up', b.follow_up_date, b.next_action || null, 'Medium')
  }
  // qualified suspect handoff
  if (b.qualification === 'Qualified suspect' || b.qualification === 'Meeting booked') {
    const summary = JSON.stringify({
      firm: company.name, contact_id: b.contact_id, what_they_said: b.discussed, current_position: b.marketing_situation,
      growth_priorities: b.growth_priorities, buying_signals: b.buying_signals, next_action: b.next_action
    })
    db.prepare('INSERT INTO qualified_suspects (company_id,contact_id,call_log_id,summary) VALUES (?,?,?,?)')
      .run(b.company_id, b.contact_id || null, info.lastInsertRowid, summary)
  }
  res.json({ id: info.lastInsertRowid })
})

r.get('/callprep/:companyId', (req, res) => {
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.companyId)
  if (!c) return res.status(404).json({ error: 'not found' })
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(c.id)
  const primary = contacts.find(x => x.is_primary) || contacts[0] || null
  const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC LIMIT 5').all(c.id)
  const lastCall = calls[0] || null
  const caseStudies = db.prepare('SELECT * FROM case_studies').all()
  // pick relevant case studies by practice area / objection
  const relevant = caseStudies.filter(cs => (c.practice_areas || '').toLowerCase().includes((cs.practice_area || '').toLowerCase().split('/')[0].trim().toLowerCase()))
  const picked = (relevant.length ? relevant : caseStudies).slice(0, 2)
  const prep = {
    firm_overview: `${c.name} — ${c.location || 'UK'}. ${c.employees ? c.employees + ' employees.' : ''} ${c.practice_areas || ''}`,
    size_evidence: c.employees_evidence || 'Unknown',
    contact: primary ? `${primary.name}, ${primary.title || ''}` : 'No contact on file',
    phone: primary ? (primary.phone_direct || primary.phone_main || 'No number') : 'No number',
    previous_conversations: calls.map(x => `${x.date}: ${x.outcome || ''} — ${x.discussed || ''}`).join(' | ') || 'None',
    previous_objections: calls.map(x => x.objections).filter(Boolean).join(' | ') || 'None',
    agency: c.existing_agency || 'Unknown',
    buying_signals: c.growth_signals || c.recruitment_signals || 'Unknown',
    talking_points: [
      c.growth_signals ? `Growth signal: ${c.growth_signals}` : 'Ask about 2027 growth priorities.',
      c.existing_agency ? `Agency situation: ${c.existing_agency}` : 'Explore how they attract clients today.',
      c.website_info ? `Website: ${c.website_info}` : 'Explore website and enquiry process.',
    ],
    opening: `Hi, this is Sashin from Distinct Strategies. We work exclusively with law firms. I know it's a busy time — have I caught you at a bad moment?`,
    gatekeeper_script: `Hello, could you put me through to ${primary ? primary.name : 'the person who looks after marketing'} please? It's Sashin from Distinct Strategies — we work exclusively with law firms and I'm calling about their marketing and new client enquiries. Who is the best person to speak to about that?`,
    decision_maker_script: `Thanks for taking the call. I'll be brief. We work exclusively with law firms and help them attract the right people, generate enquiries and turn those enquiries into instructed cases and revenue. I'm not trying to sell you anything today — I'd like to understand how you're generating new client enquiries at the moment and whether there's a gap we could help with.`,
    discovery_questions: [
      'Tell me a little about your growth priorities for 2027.',
      'How are you currently generating new client enquiries?',
      'Am I right in saying that growing your private client / conveyancing / immigration department is a priority?',
      'What does a good month look like for you in terms of new matters?',
      'How are you tracking enquiries through to instructed cases?',
    ],
    possible_objections: ['We already have an agency.', 'Our marketing is in-house.', 'Our website is fine.', 'We get all our work through referrals.', 'We have no budget.', 'Send me an email.'],
    objection_responses: 'Agree → share an anonymised client story → ask a question. Never disclose client names.',
    case_studies: picked.map(cs => `${cs.practice_area}: ${cs.result}`),
    close: `Based on what you've shared, I'd suggest we take 20 minutes to look at your full customer journey — from marketing through to your website and enquiry process — and identify at least seven revenue opportunities you could implement within 30 days. You can implement them yourselves alongside your existing agency, or we can help deliver them. Does that sound useful?`,
    followup_email: `Subject: Following up — ${c.name}\n\nHi ${primary ? primary.name.split(' ')[0] : ''},\n\nThanks for your time today. As discussed, I'd welcome 20 minutes to review your customer journey and identify seven revenue opportunities you could implement within 30 days.\n\nBest regards,\nSashin\nDistinct Strategies`,
    restrictions: c.calling_restrictions ? `${c.calling_restrictions}: ${c.restriction_reason || ''}` : 'None recorded',
    dial_clearance: c.calling_restrictions || 'Not specified',
  }
  res.json(prep)
})

export default r
