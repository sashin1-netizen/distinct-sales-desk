import { db } from '../db.js'

const BLOCKED_OUTCOMES_TODAY = ['VM', 'Voicemail', 'NA', 'No Answer', 'Busy', 'GK', 'Gatekeeper', 'Dropped', 'WFH']
const BLOCKED_RESTRICTIONS = ['Not Interested', 'DNC', 'Opt-out', 'Blocked', 'No-calls', 'Email-only', 'Dan-owned', 'Meeting-protected', 'Over-cap', 'Invalid']
const MARKETING_TITLES = ['marketing', 'business development', 'bd', 'digital', 'growth', 'client development', 'client experience', 'commercial']

export function checkClearance(companyId) {
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(companyId)
  if (!c) return { eligible: false, reasons: ['Company not found'], rule_ids: [] }

  const reasons = []
  const rule_ids = []

  // KR-009, KR-023: Hard stops
  if (c.qualification_status === 'Not Interested' || c.qualification_status === 'Disqualified') {
    reasons.push('Firm is marked Not Interested or Disqualified')
    rule_ids.push('KR-009', 'KR-023')
  }
  if (c.calling_restrictions) {
    const r = c.calling_restrictions.toLowerCase()
    for (const br of BLOCKED_RESTRICTIONS) {
      if (r.includes(br.toLowerCase())) {
        reasons.push(`Calling restriction: ${c.calling_restrictions}`)
        rule_ids.push('KR-009')
        break
      }
    }
  }

  // KR-006: 15 attempt cap
  if ((c.touch_count || 0) >= 15) {
    reasons.push(`Touch count ${c.touch_count} >= 15 lifetime cap`)
    rule_ids.push('KR-006')
  }

  // KR-007, KR-008: Same-day rules
  const today = new Date().toISOString().slice(0, 10)
  const todayCalls = db.prepare("SELECT * FROM call_logs WHERE company_id=? AND date=?").all(companyId, today)
  if (todayCalls.length > 0) {
    reasons.push('Already called today')
    rule_ids.push('KR-007')
    const lastOutcome = todayCalls[todayCalls.length - 1].outcome
    if (BLOCKED_OUTCOMES_TODAY.some(o => (lastOutcome || '').toLowerCase().includes(o.toLowerCase()))) {
      reasons.push(`Same-day repeat blocked after ${lastOutcome}`)
      rule_ids.push('KR-008')
    }
  }

  // KR-001, KR-002: Decision-maker
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(companyId)
  const primary = contacts.find(x => x.is_primary) || contacts[0]
  if (!primary || !primary.name) {
    reasons.push('No named Marketing/BD contact')
    rule_ids.push('KR-001')
  } else {
    const title = (primary.title || '').toLowerCase()
    const hasMarketingTitle = MARKETING_TITLES.some(t => title.includes(t))
    if (!hasMarketingTitle) {
      reasons.push(`Contact title "${primary.title}" is not a Marketing/BD role`)
      rule_ids.push('KR-002', 'KR-038')
    }
  }

  // KR-003: Headcount — mandatory qualification field
  // Verified 50-550 → continue; verified outside → blocked; null/unverified/outdated → Research Required (not eligible)
  if (c.employees === null || c.employees === undefined) {
    reasons.push('Headcount not verified — research required')
    rule_ids.push('KR-003')
  } else if (c.employees < 50 || c.employees > 550) {
    reasons.push(`Employee count ${c.employees} outside 50-550 range`)
    rule_ids.push('KR-003')
  } else if (!c.employees_evidence || String(c.employees_evidence).trim() === '') {
    reasons.push('Headcount unverified — no evidence source recorded')
    rule_ids.push('KR-003')
  } else {
    const ev = String(c.employees_evidence).toLowerCase()
    if (ev.includes('outdated') || ev.includes('conflicting') || ev.includes('unverified')) {
      reasons.push('Headcount evidence outdated or conflicting — research required')
      rule_ids.push('KR-003')
    }
  }

  // KR-004, KR-005: Phone route
  if (primary) {
    const phone = primary.phone_direct || primary.phone_main
    if (!phone) {
      reasons.push('No verified phone number')
      rule_ids.push('KR-004')
    } else {
      const clean = phone.replace(/\s/g, '')
      if (clean.startsWith('07') || clean.startsWith('+447')) {
        reasons.push('Mobile number not allowed')
        rule_ids.push('KR-005')
      }
    }
  }

  // KR-011: Weekend check
  const day = new Date().getDay()
  if (day === 0 || day === 6) {
    reasons.push('Weekend — no routine outbound calling')
    rule_ids.push('KR-011')
  }

  // KR-037: Legal sector (basic check)
  if (c.traffic_light === 'Red' && !c.traffic_reason) {
    // Red without reason is suspicious
  }

  const eligible = reasons.length === 0
  return {
    eligible,
    reasons,
    rule_ids: [...new Set(rule_ids)],
    company: c,
    contact: primary || null,
    touch_count: c.touch_count || 0,
    remaining_attempts: Math.max(0, 15 - (c.touch_count || 0)),
  }
}

export function explainEligibility(companyId) {
  const result = checkClearance(companyId)
  return {
    company_id: companyId,
    company_name: result.company ? result.company.name : null,
    eligible: result.eligible,
    reasons: result.reasons,
    rules_applied: result.rule_ids,
    touch_count: result.touch_count,
    remaining_attempts: result.remaining_attempts,
    contact: result.contact ? { name: result.contact.name, title: result.contact.title } : null,
    traffic_light: result.company ? result.company.traffic_light : null,
    qualification_status: result.company ? result.company.qualification_status : null,
  }
}
