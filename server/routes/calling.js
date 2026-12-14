import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { checkClearance, explainEligibility } from '../lib/clearance.js'
import { findNextCall } from '../lib/nextCall.js'
import { getSystemPrompt } from '../lib/businessKnowledge.js'

const r = Router()
r.use(requireAuth)

// ---------- Static content: scripts, objections, gatekeeper, voicemail, case studies ----------

const SCRIPTS = {
  standard: {
    id: 'standard',
    name: 'Standard growth opener',
    opening: `Hi [First Name], it's Sashin from Distinct Strategies. We work exclusively with law firms. I'll only take a few minutes of your time.

We help law firms attract the right people, turn that interest into suitable enquiries, and convert those enquiries into instructed cases and revenue.

I noticed [verified firm-specific signal], and I wanted to understand how you're approaching growth at [Firm Name] at the moment.`,
    opening_no_signal: `Hi [First Name], it's Sashin from Distinct Strategies. We work exclusively with law firms. I'll only take a few minutes of your time.

We help firms attract the right people, generate suitable enquiries and turn those enquiries into instructed cases.

I wanted to understand how you're approaching growth at [Firm Name] at the moment.`,
    stages: [
      { stage: 'Stage 0 — Before the call', title: 'Preparation', body: 'Gather correct firm, decision-maker, verified job title, verified phone route, current commercial trigger, previous call history, agency/internal support info, previous buyer responses, known growth priorities, restrictions, and correct next action. Prepare two or three firm-specific talking points. Do not invent a business signal, website problem, or agency relationship.' },
      { stage: 'Stage 1 — Opening', title: 'First 15 seconds', body: 'The prospect must understand: who is calling, who Distinct Strategies works with, why the conversation is relevant, and that it will not be an endless sales pitch.' },
      { stage: 'Stage 2 — Growth priorities', title: 'Discover growth priorities', body: 'Start broad: "Which practice areas or types of work are you most focused on growing at the moment?" Then explore: "What is making that a priority?" "How is that going so far?" "What has been working well?" "What are you hoping to achieve over the next six to twelve months?"' },
      { stage: 'Stage 3 — Current position', title: 'Explore current position', body: '"How is marketing currently supporting those growth priorities?" "Which channels are bringing in most of the interest?" "How are the website, search and other marketing activity contributing?" "What is happening between someone first finding the firm and making an enquiry?"' },
      { stage: 'Stage 4 — Enquiry quality', title: 'Enquiry quality and performance', body: '"How are you finding the quality of those enquiries?" "Are they generally the type of work the partners want more of?" "Can you see which enquiries turn into actual instructed matters?" "How are you measuring the return on your marketing investment?"' },
      { stage: 'Stage 5 — Explore the gap', title: 'Explore the gap', body: '"What has been the main thing holding that back?" "What have you already tried?" "How has that worked?" "What does that make more difficult for the team?" "What is the commercial impact?" "What would you ideally like to improve?"' },
      { stage: 'Stage 6 — Repeat and confirm', title: 'Summarise and confirm', body: '"So, just to make sure I have understood, you are looking to grow [their priority], and at the moment [their confirmed situation] is making that more difficult. Have I got that right?" Wait for confirmation.' },
      { stage: 'Stage 7 — Share one observation', title: 'Permission to share', body: '"Would it be alright if I shared one thing that stood out from our experience working with legal firms?" Share one relevant, neutral observation. Do not list multiple website defects.' },
    ],
  },
  growth: {
    id: 'growth',
    name: 'Growth-focused alternative',
    opening: 'We work exclusively with legal firms to help them grow their practice areas. Tell me, how are you tackling growth at the moment?',
  },
  sharper: {
    id: 'sharper',
    name: 'Sharper commercial alternative',
    opening: 'We help law firms improve the journey from Google search right through to an instructed case. Are you finding the bigger challenge is generating enough enquiries, or the quality or converting the enquiries you are already receiving?',
  },
}

const OBJECTIONS = [
  { type: 'We already have an agency', acknowledge: 'Of course. I would expect a firm of your size to have support already. We are not looking to replace them. I am interested in how you are finding the experience with them at the moment.', questions: ['Are you happy with the quality of enquiries they are generating?', 'Do you feel you are getting a good return on your marketing investment?', 'Are they tracking enquiries all the way through to instructed cases?', 'Is there anything you wish the current agency did differently?'], next_step: 'If they identify a real gap, explore it. If genuinely satisfied, respect that.', stop: 'If fully satisfied with no gap, exit respectfully.' },
  { type: 'We handle everything in-house', acknowledge: 'Understood. I am not looking to replace your internal team. I am interested in how you are supporting the firm growth priorities.', questions: ['How clearly can you connect the website journey with enquiry quality and instructed work?'], next_step: 'If fully covered, exit.', stop: 'If fully covered, exit respectfully.' },
  { type: 'Our website is fine', acknowledge: 'That is good to hear.', questions: ['What gives you confidence that it is performing well?', 'Are you measuring the quality of the enquiries as well as the volume?'], next_step: 'Do not argue. Explore measurement.', stop: 'If no gap, exit.' },
  { type: 'The website is just a brochure', acknowledge: 'Understood.', questions: ['Is the firm looking to grow any particular practices or services at the moment?', 'How does the website support the firm growth?'], next_step: 'Explore how the website supports growth.', stop: 'If no opportunity, exit.' },
  { type: 'Most of our work comes from referrals', acknowledge: 'That is a strong position to be in.', questions: ['What else is contributing when the firm wants to grow a specific practice?', 'How does the online journey support existing relationships?'], next_step: 'Explore how online supports relationships.', stop: 'If no gap, exit.' },
  { type: 'We get enough leads', acknowledge: 'That is useful to know.', questions: ['Is the bigger priority now the quality of those enquiries and how many become suitable instructed matters?'], next_step: 'If no gap, do not force an offer.', stop: 'If no gap, exit.' },
  { type: 'We are happy with the results', acknowledge: 'That is a good position.', questions: ['What do you use as the main measure of success: enquiry volume, quality, or instructed matters?'], next_step: 'If genuinely satisfied, respect it.', stop: 'If satisfied, exit.' },
  { type: 'We have recently redesigned the website', acknowledge: 'Understood.', questions: ['What were the main objectives behind the rebuild?', 'How will you measure performance?', 'When would be a suitable time to revisit once data is available?'], next_step: 'Respect timing.', stop: 'If too early, schedule follow-up.' },
  { type: 'We have already had an audit', acknowledge: 'Understood.', questions: ['What did that audit focus on?', 'Did it look at the full journey through to suitable enquiries and instructions?'], next_step: 'Do not criticise previous work.', stop: 'If covered, exit.' },
  { type: 'We do not have a budget', acknowledge: 'Understood.', questions: ['Is that because there is not budget for external support generally, or because there is not a current commercial issue that needs attention?'], next_step: 'Do not invent a free implementation promise.', stop: 'If no budget and no issue, exit.' },
  { type: 'Send me an email', acknowledge: 'Absolutely.', questions: ['So I keep it relevant, which area would be most useful to focus on: enquiry quality, the overall journey, or measurement?'], next_step: 'Confirm email address and exact next step. Do not send email simply because someone is ending the call politely.', stop: 'If no genuine interest, do not send.' },
  { type: 'We are too busy', acknowledge: 'Of course.', questions: ['Is there a better time to catch you, or is growth not something you are looking at right now?'], next_step: 'If they provide a time, record it exactly. Never invent a return date.', stop: 'If no time given, exit.' },
  { type: 'It is not a priority', acknowledge: 'Understood.', questions: ['What is taking priority from a growth or marketing perspective at the moment?'], next_step: 'If no relevant opportunity, respect it.', stop: 'If no opportunity, exit.' },
  { type: 'I am not the right person', acknowledge: 'Understood.', questions: ['Who would normally lead the firm Marketing or Business Development priorities?', 'Would an introduction be possible?'], next_step: 'Do not conduct full discovery with someone who cannot own the opportunity.', stop: 'Redirect to correct owner.' },
  { type: 'The partners need to decide', acknowledge: 'Of course.', questions: ['Which partner would normally be involved in that decision?', 'Would it make sense to arrange a short conversation with you, the relevant partner, and Danny?'], next_step: 'Do not treat partner approval as already obtained.', stop: 'If partner needed, arrange joint call.' },
  { type: 'We have got everything covered', acknowledge: 'Understood.', questions: ['Just so I do not misunderstand, is the entire journey through to suitable enquiries and instructions covered as well?'], next_step: 'If yes, exit. If a real gap exists, continue only around that gap.', stop: 'If fully covered, exit.' },
  { type: 'Not interested / removal request', acknowledge: 'Understood. Thank you for your time.', questions: [], next_step: 'Stop immediately. Do not ask another sales question. Trigger the appropriate CRM restriction.', stop: 'Stop immediately. No further questions.' },
]

const GATEKEEPER_SCRIPTS = [
  { title: 'Initial request', text: 'Hi, could I speak with [Contact Name], please?' },
  { title: 'If asked who is calling', text: 'It is Sashin from Distinct Strategies.' },
  { title: 'If asked what it is about', text: 'We work exclusively with law firms. I wanted to ask [Name] a quick question about the firm growth priorities and how the marketing journey is supporting the practice areas they are looking to develop.' },
  { title: 'If they ask for more detail', text: 'We help law firms attract the right people, generate suitable enquiries and understand how those enquiries become instructed matters. I thought it would be relevant to speak with [Name] because of their Marketing/Business Development role.' },
  { title: 'If the contact is unavailable', text: 'No problem. When would normally be the best time to catch them? Do they have a preferred direct office line or extension?' },
  { title: 'If the contact is in a meeting', text: 'Of course. Is there a better time later today, or would another working day be more suitable?' },
  { title: 'If the contact is on annual leave', text: 'Understood. Do you know when they are expected back?' },
  { title: 'If the contact has left the firm', text: 'Thank you. Who currently manages the relevant Marketing or Business Development function?' },
  { title: 'If asked to email', text: 'Of course. Could I confirm the appropriate email address, and whether there is anything specific [Name] would want me to focus on?' },
]

const VOICEMAIL_OPTIONS = [
  { id: 'A', name: 'Signal-based', text: 'Hi [Name], it is Sashin from Distinct Strategies. I noticed [verified firm-specific signal], and there was one thing I wanted to compare with you around how the firm is attracting the right enquiries and turning those into instructed work. Give me a call on [verified Distinct Strategies callback number]. Again, it is Sashin from Distinct Strategies.' },
  { id: 'B', name: 'Growth-based', text: 'Hi [Name], it is Sashin from Distinct Strategies. I wanted to ask you a quick question about the firm current growth priorities and how the client journey is supporting them. I will try you again another time. Thanks.' },
  { id: 'C', name: 'Follow-up voicemail', text: 'Hi [Name], Sashin from Distinct Strategies. We spoke about [confirmed previous topic], and I wanted to follow up on that point. You can reach me on [verified callback number]. Thanks.' },
]

const CASE_STUDIES = [
  { id: 'family-law-lead-quality', practice_area: 'Family law', problem: 'Low quotable enquiry rate and high cost per enquiry', result: 'Improved quotable enquiries from approximately 30% to 60%, while reducing cost per enquiry by more than 40%.', source: 'Case Studies PDF', note: 'Coaching example. Do not merge with Nayyars figures.' },
  { id: 'nayyars-conveyancing', practice_area: 'Conveyancing', problem: 'Low enquiry quality and high cost per lead', result: 'Cost per lead reduced from £89 to £57. Quotable enquiries increased from 33% to 60%. 7x quoted case value over three months.', source: 'Case Studies PDF', note: 'Nayyars case study. Separate from family law coaching example.' },
  { id: 'mchale-probate', practice_area: 'Probate / Private client', problem: 'High cost per quotable lead', result: 'Cost per lead for quotable contentious probate cases reduced from £120 to £52. 70% quotable queries. 52% growth in probate enquiries over six months.', source: 'Case Studies PDF', note: 'McHale and Co case study.' },
  { id: 'vanessa-ganguin-immigration', practice_area: 'Immigration', problem: 'Low non-brand visibility', result: '900% growth in non-brand organic clicks. 3.1k additional quarterly clicks compared with the previous year. 1,975% growth on business immigration pages. Traffic/search visibility metrics, not confirmed enquiry or revenue growth.', source: 'Case Studies PDF', note: 'Vanessa Ganguin case study. Traffic metrics only.' },
  { id: 'biker-lawyers-motorcycle', practice_area: 'Motorcycle injury', problem: 'Paid search performance', result: '70% of ad leads were quotable. 3x case value converted from ad spend in three months. Initial CPCs of up to £73 later reduced to £8.08.', source: 'Case Studies PDF', note: 'Biker Lawyers case study. CPC not CPL.' },
]

const BRANCHES = {
  'needs more enquiries': { name: 'A. Prospect needs more enquiries', questions: ['Where are most of the enquiries currently coming from?', 'Which practice areas need more suitable enquiries?', 'What is working best at the moment?', 'What would you ideally like to see improve?'] },
  'plenty of enquiries': { name: 'B. Prospect gets plenty of enquiries', intro: 'That is useful to know. In that case, I would not frame this around simply generating more leads. The question is whether the demand you are already getting is turning into the right work.', questions: ['Can you see which enquiries become the matters the firm actually wants?', 'How are you measuring the quality of those enquiries?'] },
  'referrals': { name: 'C. Prospect relies on referrals', intro: 'Completely understood. Referrals are an important part of many legal practices.', questions: ['When someone is referred and then visits the firm website to validate the expertise or find the right person, how are you looking at that journey?', 'Is there a particular practice or client type you are looking to grow?'] },
  'google ads': { name: 'D. Prospect uses Google Ads', questions: ['How is it performing in terms of the enquiries it brings in?', 'How do you assess the quality of those enquiries?', 'Can you connect the campaign activity through to instructed cases?'] },
  'seo': { name: 'E. Prospect focuses on SEO', questions: ['Which practice areas are most important from an organic search perspective?', 'Is the visibility bringing the right kind of work?', 'How do you measure whether that traffic becomes suitable enquiries?'] },
  'new website': { name: 'F. Prospect has a new website', intro: 'That is good to hear. The rebuild itself is not really the question. It is what the new journey is helping the firm achieve.', questions: ['What were the main growth goals behind the relaunch?', 'How are you judging whether it is helping those areas?'] },
  'in-house team': { name: 'G. Prospect has a strong in-house team', intro: 'Understood. I am not looking to replace the internal team.', questions: ['How clearly can the team connect the website journey with enquiry quality and instructed work?'] },
  'multiple agencies': { name: 'H. Prospect has multiple agencies', questions: ['How are the different agencies and internal teams working together around the firm overall growth priorities?', 'Can you see the full journey from interest through to instructed work?'] },
  'chambers': { name: 'I. Barristers chambers', intro: 'Tailor to expertise, practice areas, barrister/team visibility, instructing solicitors, client or solicitor enquiries, how visitors find the correct specialist, and the relationship-led instruction model.', questions: ['With that expertise being promoted, which practice area or type of work are you most interested in developing?', 'When someone comes online looking for that expertise, how clearly can they find the right barrister or team?'] },
}

const OFFER = {
  name: 'Seven revenue opportunities within 30 days',
  wording: 'Based on what you have mentioned about [their confirmed priority] and [their confirmed issue], I think there could be a worthwhile opportunity to look at the bigger picture. What we are looking to do is identify at least seven actionable revenue opportunities within 30 days across the journey from attracting the right people through to enquiries and instructed work. Your team can implement those opportunities internally, or we can support you with them. I think it would be worth getting Danny involved in a focused conversation to look at what that could mean for the firm.',
  close: 'Would [actual available option one] or [actual available option two] generally work better?',
  note: 'This is not a guarantee of seven new clients, seven cases, a particular revenue figure, or a specific financial return. Only introduce after a genuine commercial priority or opportunity is identified.',
}

const OUTCOMES = ['VM', 'LVM', 'NA', 'GK', 'Busy', 'WFH', 'Leave', 'Wrong POC', 'Email requested', 'Spoke', 'Not Interested', 'Meeting Booked']

// ---------- Routes ----------

r.get('/calling/prepare/:firmId', (req, res) => {
  const firmId = Number(req.params.firmId)
  const clearance = explainEligibility(firmId)
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(firmId)
  if (!c) return res.status(404).json({ error: 'Company not found' })
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(firmId)
  const primary = contacts.find(x => x.is_primary) || contacts[0] || null
  const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC LIMIT 10').all(firmId)
  const signals = db.prepare('SELECT * FROM buying_signals WHERE company_id=?').all(firmId)
  const followups = db.prepare("SELECT * FROM follow_ups WHERE company_id=? AND status='Open'").all(firmId)
  const objections = db.prepare('SELECT * FROM objections WHERE company_id=?').all(firmId)
  const lastCall = calls[0] || null

  const prep = {
    firm: {
      id: c.id, name: c.name, website: c.website, location: c.location,
      employees: c.employees, employees_evidence: c.employees_evidence,
      practice_areas: c.practice_areas, traffic_light: c.traffic_light,
      traffic_reason: c.traffic_reason, qualification_status: c.qualification_status,
      calling_restrictions: c.calling_restrictions, restriction_reason: c.restriction_reason,
      existing_agency: c.existing_agency, growth_signals: c.growth_signals,
      recruitment_signals: c.recruitment_signals, website_info: c.website_info,
      marketing_info: c.marketing_info, seo_info: c.seo_info, ppc_info: c.ppc_info,
      touch_count: c.touch_count, last_outcome: c.last_outcome,
      next_action: c.next_action, follow_up_date: c.follow_up_date,
    },
    contact: primary ? { id: primary.id, name: primary.name, title: primary.title, email: primary.email, phone_direct: primary.phone_direct, phone_main: primary.phone_main } : null,
    all_contacts: contacts,
    clearance,
    phone_history: calls.map(x => ({ date: x.date, outcome: x.outcome, who_answered: x.who_answered, discussed: x.discussed, objections: x.objections, growth_priorities: x.growth_priorities, next_action: x.next_action })),
    previous_objections: objections,
    open_followups: followups,
    buying_signals: signals,
    previous_activity: {
      lifetime_attempts: c.touch_count || 0,
      remaining_attempts: Math.max(0, 15 - (c.touch_count || 0)),
      latest_call_date: lastCall ? lastCall.date : null,
      latest_outcome: lastCall ? lastCall.outcome : null,
      last_confirmed_priority: lastCall ? lastCall.growth_priorities : null,
      current_agency: c.existing_agency || 'Unknown',
      nurture_instructions: c.next_action || 'None',
      current_next_action: c.next_action || 'None recorded',
    },
    talking_points: [
      c.growth_signals ? 'Growth signal: ' + c.growth_signals : 'Ask about 2027 growth priorities.',
      c.existing_agency ? 'Agency situation: ' + c.existing_agency : 'Explore how they attract clients today.',
      c.website_info ? 'Website: ' + c.website_info : 'Explore website and enquiry process.',
    ],
    can_start_session: clearance.eligible,
  }
  res.json(prep)
})

r.get('/calling/scripts', (req, res) => {
  res.json(Object.values(SCRIPTS).map(s => ({ id: s.id, name: s.name })))
})

r.get('/calling/scripts/:scriptId', (req, res) => {
  const s = SCRIPTS[req.params.scriptId]
  if (!s) return res.status(404).json({ error: 'Script not found' })
  res.json(s)
})

r.get('/calling/objections', (req, res) => res.json(OBJECTIONS))
r.get('/calling/gatekeeper', (req, res) => res.json(GATEKEEPER_SCRIPTS))
r.get('/calling/voicemail', (req, res) => res.json(VOICEMAIL_OPTIONS))
r.get('/calling/case-studies', (req, res) => res.json(CASE_STUDIES))
r.get('/calling/branches', (req, res) => res.json(BRANCHES))
r.get('/calling/offer', (req, res) => res.json(OFFER))
r.get('/calling/outcomes', (req, res) => res.json(OUTCOMES))

// ---------- Session management ----------

r.post('/calling/session/start', (req, res) => {
  const { company_id, contact_id, mode } = req.body || {}
  if (!company_id) return res.status(400).json({ error: 'company_id required' })
  const clearance = checkClearance(Number(company_id))
  if (!clearance.eligible) {
    return res.status(403).json({ error: 'Firm not cleared for calling', reasons: clearance.reasons, rule_ids: clearance.rule_ids })
  }
  const info = db.prepare('INSERT INTO calling_sessions (company_id, contact_id, mode) VALUES (?,?,?)').run(company_id, contact_id || null, mode || 'live')
  res.json({ session_id: info.lastInsertRowid, company_id, contact_id, mode: mode || 'live', started_at: new Date().toISOString() })
})

r.patch('/calling/session/:sessionId/notes', (req, res) => {
  const { notes } = req.body || {}
  if (!notes) return res.status(400).json({ error: 'notes required' })
  db.prepare('UPDATE calling_sessions SET notes_json=? WHERE id=?').run(JSON.stringify(notes), req.params.sessionId)
  res.json({ ok: true, session_id: Number(req.params.sessionId) })
})

r.post('/calling/session/:sessionId/outcome', (req, res) => {
  const b = req.body || {}
  if (!b.outcome || !b.date) return res.status(400).json({ error: 'outcome and date required' })
  if (!OUTCOMES.includes(b.outcome)) return res.status(400).json({ error: 'Invalid outcome. Must be one of: ' + OUTCOMES.join(', ') })

  const session = db.prepare('SELECT * FROM calling_sessions WHERE id=?').get(req.params.sessionId)
  if (!session) return res.status(404).json({ error: 'Session not found' })

  // Idempotency: if outcome already recorded for this session, return existing
  if (session.call_log_id) {
    return res.json({ ok: true, call_log_id: session.call_log_id, session_id: Number(req.params.sessionId), duplicate: true })
  }

  // Create call log using existing canonical fields
  const info = db.prepare(`INSERT INTO call_logs (company_id,contact_id,date,outcome,who_answered,discussed,objections,growth_priorities,marketing_situation,buying_signals,qualification,next_action,follow_up_date,touch_count_after)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    session.company_id, b.contact_id || session.contact_id || null, b.date, b.outcome,
    b.who_answered || null, b.discussed || null, b.objections || null,
    b.growth_priorities || null, b.marketing_situation || null, b.buying_signals || null,
    b.qualification || null, b.next_action || null, b.follow_up_date || null,
    b.touch_count_after ?? null)

  // Update company
  const updates = {}
  if (b.touch_count_after != null && b.touch_count_after !== '') {
    updates.touch_count = Number(b.touch_count_after)
  } else {
    // Auto-increment genuine attempt count for real call outcomes
    const genuineOutcomes = ['VM','LVM','NA','GK','Busy','WFH','Leave','Wrong POC','Email requested','Spoke','Not Interested','Meeting Booked']
    if (genuineOutcomes.includes(b.outcome)) {
      const cur = db.prepare('SELECT touch_count FROM companies WHERE id=?').get(session.company_id)
      updates.touch_count = (cur?.touch_count || 0) + 1
    }
  }
  if (b.outcome) updates.last_outcome = b.outcome
  if (b.next_action) updates.next_action = b.next_action
  if (b.follow_up_date) updates.follow_up_date = b.follow_up_date
  if (b.qualification) {
    if (b.qualification === 'Meeting booked') updates.traffic_light = 'Green'
    else if (b.qualification === 'Qualified suspect') updates.traffic_light = 'Amber'
    else if (b.qualification === 'Opt-out' || b.qualification === 'No opportunity') updates.traffic_light = 'Red'
    updates.qualification_status = b.qualification
  }
  // Not Interested → restriction
  if (b.outcome === 'Not Interested') {
    updates.calling_restrictions = 'Not Interested'
    updates.restriction_reason = 'Prospect declined during call'
    updates.qualification_status = 'Not Interested'
  }
  // Removal request → immediate suppression
  if (b.removal_request === true || b.removal_request === 'true' || (b.discussed || '').toLowerCase().includes('removal request') || (b.next_action || '').toLowerCase().includes('remove from prospecting')) {
    updates.calling_restrictions = 'Removal requested — suppressed'
    updates.restriction_reason = 'Prospect requested removal from prospecting'
    updates.qualification_status = 'Not Interested'
  }
  // Invalid number → mark route for repair
  if (b.outcome === 'Wrong POC' && (b.discussed || '').toLowerCase().includes('invalid number')) {
    updates.calling_restrictions = 'Invalid number — route repair needed'
    updates.restriction_reason = 'Phone route invalid'
  }
  const sets = []; const params = []
  for (const k of Object.keys(updates)) { sets.push(`${k}=?`); params.push(updates[k]) }
  if (sets.length) { sets.push("updated_at=datetime('now')"); params.push(session.company_id); db.prepare(`UPDATE companies SET ${sets.join(',')} WHERE id=?`).run(...params) }

  // Follow-up
  if (b.follow_up_date) {
    const reason = (b.outcome || 'Call follow-up') + (b.who_answered ? ' (via ' + b.who_answered + ')' : '')
    db.prepare('INSERT INTO follow_ups (company_id,contact_id,reason,agreed_date,next_action,priority) VALUES (?,?,?,?,?,?)')
      .run(session.company_id, b.contact_id || session.contact_id || null, reason, b.follow_up_date, b.next_action || null, 'Medium')
  }
  // Email requested: annotate who requested (buyer vs gatekeeper) in the follow-up reason already captured above via who_answered
  // Qualified suspect handoff
  if (b.qualification === 'Qualified suspect' || b.qualification === 'Meeting booked') {
    const company = db.prepare('SELECT * FROM companies WHERE id=?').get(session.company_id)
    const summary = JSON.stringify({ firm: company.name, contact_id: b.contact_id || session.contact_id, what_they_said: b.discussed, current_position: b.marketing_situation, growth_priorities: b.growth_priorities, buying_signals: b.buying_signals, next_action: b.next_action })
    db.prepare('INSERT INTO qualified_suspects (company_id,contact_id,call_log_id,summary) VALUES (?,?,?,?)').run(session.company_id, b.contact_id || session.contact_id || null, info.lastInsertRowid, summary)
  }
  // Objection log
  if (b.objections) {
    db.prepare('INSERT INTO objections (company_id, contact_id, objection_type, notes) VALUES (?,?,?,?)').run(session.company_id, b.contact_id || session.contact_id || null, b.objection_type || 'General', b.objections)
  }

  // Update session
  db.prepare("UPDATE calling_sessions SET ended_at=datetime('now'), outcome=?, call_log_id=? WHERE id=?").run(b.outcome, info.lastInsertRowid, req.params.sessionId)

  res.json({ ok: true, call_log_id: info.lastInsertRowid, session_id: Number(req.params.sessionId) })
})

function scoreCall(text) {
  const t = (text || '').toLowerCase()
  const has = (kw) => kw.some(k => t.includes(k))
  const cat = (name, max, evidence, found) => ({ category: name, max, score: found ? max : 0, evidence: found ? evidence : 'Not Assessable — insufficient evidence', assessable: found })
  const permission = has(['permission', 'few minutes', 'take a moment', 'alright to speak', 'ok to talk'])
  const relevance = has(['growth', 'practice area', 'marketing', 'enquiries', 'instructed', 'priority'])
  const discovery = has(['how are you', 'what are', 'tell me', 'current', 'channels', 'volume', 'quality'])
  const alra = has(['so what you', 'just to make sure', 'have i got that right', 'summarise', 'repeat'])
  const pain = has(['difficult', 'holding back', 'challenge', 'impact', 'commercial', 'problem'])
  const objection = has(['agency', 'in-house', 'referral', 'budget', 'website', 'audit', 'not interested'])
  const positioning = has(['distinct strategies', 'law firms', 'help law', 'customer journey'])
  const close = has(['next step', 'meeting', 'callback', 'email', 'follow up', 'available'])
  const categories = [
    cat('Permission', 10, 'Opening asked permission / set time expectation', permission),
    cat('Relevance', 15, 'Connected to firm growth/practice areas', relevance),
    cat('Discovery', 20, 'Asked open discovery questions', discovery),
    cat('Ask/Listen/Repeat/Ask', 15, 'Summarised and confirmed prospect words', alra),
    cat('Pain and impact', 15, 'Explored commercial impact of challenges', pain),
    cat('Objection discovery', 10, 'Explored objections', objection),
    cat('Positioning', 5, 'Positioned Distinct Strategies correctly', positioning),
    cat('Close', 10, 'Agreed a clear next step', close),
  ]
  const total = categories.reduce((a, c) => a + c.score, 0)
  const improvements = []
  if (!permission) improvements.push('Set permission and time expectation in the first 15 seconds.')
  if (!alra) improvements.push('Summarise and confirm the prospect words before moving on.')
  if (!close) improvements.push('Agree a specific next step or close.')
  if (improvements.length === 0) improvements.push('Strong structure. Focus on deepening one discovery area next time.')
  return { categories, total, max: 100, improvements: improvements.slice(0, 2), note: 'Scored only on evidence present in the notes/transcript. Categories without evidence are marked Not Assessable.' }
}

r.post('/calling/session/:sessionId/review', (req, res) => {
  const { notes, transcript } = req.body || {}
  const session = db.prepare('SELECT * FROM calling_sessions WHERE id=?').get(req.params.sessionId)
  if (!session) return res.status(404).json({ error: 'Session not found' })
  const text = [notes, transcript].filter(Boolean).join('\n')
  const score = scoreCall(text)
  db.prepare('UPDATE calling_sessions SET review_json=? WHERE id=?').run(JSON.stringify({ notes, transcript, score, reviewed_at: new Date().toISOString() }), req.params.sessionId)
  res.json({ ok: true, session_id: Number(req.params.sessionId), score })
})

r.post('/calling/review-score', (req, res) => {
  const { notes, transcript } = req.body || {}
  const text = [notes, transcript].filter(Boolean).join('\n')
  const score = scoreCall(text)
  res.json({ ok: true, score })
})

r.get('/calling/session/:sessionId/score', (req, res) => {
  const session = db.prepare('SELECT * FROM calling_sessions WHERE id=?').get(req.params.sessionId)
  if (!session) return res.status(404).json({ error: 'Session not found' })
  let review = {}
  try { review = JSON.parse(session.review_json || '{}') } catch {}
  res.json({ session_id: Number(req.params.sessionId), score: review.score || null })
})

r.get('/calling/session/:sessionId', (req, res) => {
  const session = db.prepare('SELECT * FROM calling_sessions WHERE id=?').get(req.params.sessionId)
  if (!session) return res.status(404).json({ error: 'Session not found' })
  res.json(session)
})

// Practice mode: no CRM writes, no session creation in calling_sessions with mode 'live'
r.post('/calling/practice/roleplay', async (req, res) => {
  const { scenario, message, history } = req.body || {}
  if (!message) return res.status(400).json({ error: 'message required' })
  const { chat } = await import('../lib/ai.js')
  const systemPrompt = getSystemPrompt('coach') + '\n\nYou are role-playing as a legal-sector decision-maker. Stay in character. Do not be overly cooperative. Respond naturally and concisely. Scenario: ' + (scenario || 'General practice')
  const messages = [{ role: 'system', content: systemPrompt }]
  if (Array.isArray(history)) messages.push(...history)
  messages.push({ role: 'user', content: message })
  try {
    const reply = await chat(messages, { feature: 'practice' })
    res.json({ reply })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// ---------- Next Call (intelligent) ----------
r.get('/calling/next', (req, res) => {
  const skipParam = req.query.skip || ''
  const skipIds = String(skipParam).split(',').map(s => s.trim()).filter(Boolean)
  try {
    const result = findNextCall(skipIds)
    res.json(result)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// ---------- Live AI coaching ----------
r.post('/calling/coach', async (req, res) => {
  const { firm_id, stage, notes, question } = req.body || {}
  let context = ''
  if (firm_id) {
    try {
      const prep = null
    } catch {}
  }
  const { chat } = await import('../lib/ai.js')
  const systemPrompt = getSystemPrompt('coach') + '\n\nYou are a live call coach. Given the prospect context, current stage, and notes, suggest the next best question, a natural response to any objection, identify when discovery is sufficient, when a case study may be relevant, when the seven-opportunity offer is appropriate, and a suitable closing approach. Highlight missing information. Warn when the user is about to state something unsupported. Never invent prospect answers, metrics, case studies, signals, or contact details. Never override clearance. Be concise and spoken-friendly.'
  const userMsg = `Stage: ${stage || 'unknown'}\nNotes so far: ${JSON.stringify(notes || {})}\nUser question: ${question || 'What should I say or ask next?'}\nProvide a concise coaching suggestion.`
  try {
    const reply = await chat({ messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMsg }], feature: 'coach' })
    if (!reply.ok) {
      const fallback = ruleBasedCoach(stage, notes)
      return res.json({ suggestion: fallback, source: 'rule-based', error: reply.error })
    }
    res.json({ suggestion: reply.text, source: 'ai', provider: reply.provider, model: reply.model })
  } catch (e) {
    // rule-based fallback
    const fallback = ruleBasedCoach(stage, notes)
    res.json({ suggestion: fallback, source: 'rule-based' })
  }
})

function ruleBasedCoach(stage, notes) {
  const n = notes || {}
  const lines = []
  lines.push('Rule-based coaching (AI unavailable):')
  if (!n.growth_priority) lines.push('- Ask: "What are the main growth priorities for the firm over the next 6 to 12 months?"')
  else lines.push('- Growth priority recorded: ' + n.growth_priority + '. Confirm and deepen.')
  if (!n.confirmed_problems) lines.push('- Ask: "What has been the main thing holding that back?"')
  if (!n.current_marketing) lines.push('- Ask: "How is marketing currently supporting those growth priorities?"')
  if (!n.enquiry_quality) lines.push('- Ask: "How are you finding the quality of those enquiries?"')
  if (!n.measurement) lines.push('- Ask: "How are you measuring the return from your current marketing activity?"')
  if (n.objections) lines.push('- Objection noted. Use Acknowledge → Clarify → Reframe → Ask → Next step.')
  if (stage === 'close') lines.push('- Close: summarise their words, connect to next step, offer two real times only.')
  lines.push('- Remember: do not invent facts, metrics, or case studies. Ask, Listen, Repeat, Ask.')
  return lines.join('\n')
}

export default r
