import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { checkClearance } from '../lib/clearance.js'

const r = Router()
r.use(requireAuth)

const ALLOWED_TERRITORY = ['london', 'south east', 'scotland', 'northern', 'manchester']

function isBlocked(c, contacts) {
  const clearance = checkClearance(c.id)
  const reasons = [...clearance.reasons]
  // Manchester exclusion (business rule)
  const loc = (c.location || '').toLowerCase()
  if (loc.includes('manchester')) reasons.push('Manchester not authorised')
  return [...new Set(reasons)]
}

function researchNeeded(c, contacts, primary) {
  const reasons = []
  if (!primary) reasons.push('No primary contact on file')
  if (primary && !primary.phone_direct && !primary.phone_main) reasons.push('No verified phone number')
  if (!c.last_verified && !c.employees) reasons.push('Unverified firm data')
  if (!c.location) reasons.push('Location unknown')
  return reasons
}

function score(c, contacts, primary, calls, signals) {
  let s = 0
  const why = []
  if (c.traffic_light === 'Amber') { s += 3; why.push('Amber: qualified suspect / potential opportunity') }
  if (c.traffic_light === 'Green') { s += 4; why.push('Green: clear opportunity') }
  // follow-up due
  const openFu = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE company_id=? AND status='Open'").get(c.id).c
  if (openFu > 0) { s += 3; why.push('Open follow-up scheduled') }
  // overdue follow-up
  const overdue = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE company_id=? AND status='Open' AND agreed_date < date('now')").get(c.id).c
  if (overdue > 0) { s += 2; why.push('Overdue callback') }
  // previous objection recoverable
  const lastOutcome = (c.last_outcome || '').toLowerCase()
  const recoverable = ['agency','in-house','in house','no budget','website','referral','too busy'].some(k => lastOutcome.includes(k))
  if (recoverable) { s += 2; why.push('Recoverable previous objection: ' + c.last_outcome) }
  // buying signals
  if (c.growth_signals || c.recruitment_signals) { s += 2; why.push('Growth/recruitment signals present') }
  if (signals.length > 0) { s += 2; why.push(`${signals.length} buying signal(s) recorded`) }
  // previous genuine interest
  if (lastOutcome.includes('interest') || lastOutcome.includes('callback') || lastOutcome.includes('meeting')) { s += 2; why.push('Previous genuine interest') }
  // existing relationship
  if ((c.touch_count || 0) > 0 && (c.touch_count || 0) < 15) { s += 1; why.push('Existing contact history') }
  // decision-maker
  if (primary) { s += 1; why.push('Decision-maker contact on file') }
  // lead recovery: no answer with few attempts
  if (lastOutcome.includes('no answer') && (c.touch_count || 0) < 5) { s += 1; why.push('No answer with few attempts') }
  // red penalty
  if (c.traffic_light === 'Red') { s -= 2; why.push('Red: lower priority') }
  return { score: s, why }
}

function buildRecommendation(c) {
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(c.id)
  const primary = contacts.find(x => x.is_primary) || contacts[0] || null
  const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC LIMIT 5').all(c.id)
  const signals = db.prepare('SELECT * FROM buying_signals WHERE company_id=?').all(c.id)
  const blockedReasons = isBlocked(c, contacts)
  const researchReasons = researchNeeded(c, contacts, primary)
  const { score: sc, why } = score(c, contacts, primary, calls, signals)

  let status = 'Recommended'
  if (blockedReasons.length > 0) status = 'Blocked'
  else if (researchReasons.length > 0) status = 'Research required'
  else if (c.calling_restrictions && c.calling_restrictions.toLowerCase() !== 'none' && c.calling_restrictions.trim() !== '') status = 'Compliance screening required'
  else if (c.traffic_light === 'Red') status = 'Manager approval required'
  else if (c.calling_restrictions && c.calling_restrictions.toLowerCase().includes('conditional')) status = 'Manager approval required'

  const previous = calls.length ? calls.map(x => `${x.date}: ${x.outcome || ''} — ${x.discussed || ''}`).join(' | ') : 'No previous calls'
  const previousObj = calls.map(x => x.objections).filter(Boolean).join(' | ') || 'None recorded'
  const changed = c.growth_signals || c.recruitment_signals || (signals.length ? signals.map(s => s.description).join('; ') : 'No new signals recorded')
  const talkingPoints = [
    c.growth_signals ? `Growth: ${c.growth_signals}` : 'Ask about 2027 growth priorities.',
    c.existing_agency ? `Agency: ${c.existing_agency}` : 'Explore how they attract clients.',
    c.website_info ? `Website: ${c.website_info}` : 'Explore website and enquiry process.',
  ]
  const nextAction = c.next_action || 'Re-engage and qualify.'
  const dialClearance = (c.calling_restrictions && c.calling_restrictions.trim()) ? c.calling_restrictions + (c.restriction_reason ? ': ' + c.restriction_reason : '') : 'None recorded'

  return {
    company: c,
    primary_contact: primary,
    phone: primary ? (primary.phone_direct || primary.phone_main) : null,
    score: sc,
    status,
    blocked_reasons: blockedReasons,
    research_reasons: researchReasons,
    why_recommended: why,
    previous: previous,
    previous_objections: previousObj,
    what_changed: changed,
    talking_points: talkingPoints,
    next_action: nextAction,
    dial_clearance: dialClearance,
    sales_priority: c.employees ? null : null,
  }
}

r.get('/next-best-call', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies').all()
  const recs = companies.map(buildRecommendation)
  // exclude blocked from recommendation? Keep but sort; top recommended should be eligible
  const eligible = recs.filter(x => x.status !== 'Blocked')
  const sorted = (eligible.length ? eligible : recs).sort((a, b) => b.score - a.score)
  const top = sorted[0] || null
  const top5 = sorted.slice(0, 5)
  res.json({ top, top5, total: companies.length })
})

r.get('/next-best-call/list', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies').all()
  const recs = companies.map(buildRecommendation).sort((a, b) => b.score - a.score)
  res.json(recs)
})

export default r
