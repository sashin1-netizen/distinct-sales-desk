import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
r.use(requireAuth)

const CASES = [
  { trigger: ['cost','expensive','price','cpl'], result: 'Cost per quotable lead reduced from £120 to £52 (57% drop); 70% of enquiries became quotable vs 30%.' },
  { trigger: ['agency','happy with'], result: 'Cost per lead reduced by 36% (from £89 to £57); quotable rate 33% to 60%; 7x quoted case value.' },
  { trigger: ['traffic','clicks','seo','google'], result: 'Non-brand organic clicks increased by 900%; immigration business pages increased by nearly 2,000%.' },
]

function analyse(text) {
  const t = (text || '').toLowerCase()
  const signals = []
  let interest = 'Unclear'
  let underlying = 'Unknown'
  let nextQ = 'Tell me a little about your growth priorities for 2027.'
  let response = 'I hear you. Can I ask — what does a good month look like for you in terms of new matters?'
  let caseStudy = null
  let continueDiscovery = true
  let outcome = 'Continue discovery'

  if (t.includes('not interested') || t.includes('no thanks') || t.includes('don\'t call')) {
    interest = 'Low / refusal'
    underlying = 'No appetite at this time'
    continueDiscovery = false
    outcome = 'Respect refusal; close politely'
    response = 'I understand. Is it a firm no, or just not right now?'
  }
  if (t.includes('agency') || t.includes('we use')) {
    signals.push('Existing agency mentioned')
    underlying = 'Agency relationship / performance question'
    nextQ = 'How do you currently measure the enquiries your agency generates through to instructed cases?'
    response = 'That makes sense — many good firms do. How do you measure those enquiries through to instructed cases?'
    caseStudy = CASES[1].result
  }
  if (t.includes('in-house') || t.includes('in house') || t.includes('our marketing')) {
    signals.push('In-house marketing')
    underlying = 'In-house capability / gap'
    nextQ = 'What would you most like to improve about your current enquiry flow?'
    response = 'That is a real strength. What would you most like to improve about your current enquiry flow?'
  }
  if (t.includes('budget') || t.includes('no money') || t.includes('cost')) {
    signals.push('Budget concern')
    underlying = 'Budget / cost sensitivity'
    nextQ = 'If we found seven things you could implement yourselves within 30 days, would that be useful?'
    response = 'I understand — budgets are tight. If we found seven things you could implement yourselves within 30 days, would that be useful?'
    caseStudy = CASES[0].result
  }
  if (t.includes('website') || t.includes('web ')) {
    signals.push('Website mentioned')
    underlying = 'Website / conversion question'
    nextQ = 'How do you currently turn website visitors into instructed cases?'
    response = 'I agree — a good website matters. How do you turn visitors into instructed cases?'
  }
  if (t.includes('referral')) {
    signals.push('Referral-led')
    underlying = 'Referral dependence'
    nextQ = 'Would you like more of the right kind of matters on top of referrals?'
    response = 'Referrals are the best kind of work. Would you like more of the right kind of matters on top?'
  }
  if (t.includes('busy') || t.includes('no time')) {
    signals.push('Time constraint')
    underlying = 'Capacity'
    nextQ = 'Shall we look ahead to your 2027 priorities and pick the top three?'
    response = 'Being busy is a good problem. Shall we look at 2027 priorities and pick the top three?'
  }
  if (t.includes('send') && t.includes('email')) {
    signals.push('Email requested')
    underlying = 'Information request'
    nextQ = 'What would you most like to see in that email?'
    response = 'Happy to. What would you most like to see in that email?'
    outcome = 'Send tailored email, then follow up'
  }
  if (t.includes('yes') || t.includes('interested') || t.includes('makes sense') || t.includes('sounds good')) {
    interest = 'Genuine interest'
    outcome = 'Move to qualification / propose meeting'
    continueDiscovery = false
  }
  if (t.includes('tell me more') || t.includes('how') || t.includes('what do you')) {
    interest = 'Curious'
    outcome = 'Continue discovery, then propose seven-opportunity review'
  }
  // case study match by trigger
  for (const cs of CASES) {
    if (cs.trigger.some(k => t.includes(k))) { caseStudy = cs.result; break }
  }
  if (interest === 'Genuine interest') {
    response = 'Great. Based on what you have shared, I would suggest 20 minutes to look at your full customer journey and identify at least seven revenue opportunities you could implement within 30 days. Does that sound useful?'
  }

  return {
    what_they_communicate: signals.length ? signals.join('; ') : 'No clear signal detected',
    underlying_challenge: underlying,
    genuine_interest: interest,
    next_question: nextQ,
    suggested_response: response,
    case_study: caseStudy,
    continue_discovery: continueDiscovery,
    recommended_outcome: outcome,
    note: 'Rule-based analysis (no live language model). Verify before acting.',
  }
}

r.post('/coach', (req, res) => {
  const { company_id, prospect_text } = req.body || {}
  if (!prospect_text) return res.status(400).json({ error: 'prospect_text required' })
  const analysis = analyse(prospect_text)
  if (company_id) {
    db.prepare('INSERT INTO call_coach_sessions (company_id, prospect_text, analysis_json) VALUES (?,?,?)')
      .run(company_id, prospect_text, JSON.stringify(analysis))
  }
  res.json(analysis)
})

r.get('/coach/history/:companyId', (req, res) => {
  const rows = db.prepare('SELECT * FROM call_coach_sessions WHERE company_id=? ORDER BY created_at DESC LIMIT 20').all(req.params.companyId)
  res.json(rows.map(x => ({ ...x, analysis: safeParse(x.analysis_json) })))
})

function safeParse(s) { try { return JSON.parse(s) } catch { return null } }

export default r
