import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
r.use(requireAuth)

const KEYWORDS = {
  'No answer': 'Retry at different times and on different days.',
  'Voicemail': 'Retry at different times; leave a short voicemail only if policy allows.',
  'Gatekeeper': 'Ask for the marketing decision-maker by name or role.',
  'New website': 'Establish whether it launched; explore commercial objectives for 2027.',
  'Website rebuild': 'Explore plans for generating enquiries from the new site.',
  'In-house': 'Explore in-house capability, gaps, and whether external support could complement.',
  'Agency': 'Explore relationship, performance, enquiry quality, ROI and tracking to instructed cases.',
  'No budget': 'Explore whether 2027 priorities or circumstances have changed.',
  'Too busy': 'Use 2027 planning as a natural reason to reconnect.',
  'Send email': 'Send a tailored email only when genuine interest exists.',
  'Callback': 'Record the specific agreed date and time.',
  'Referral': 'Explore how they convert referrals and whether digital could add volume.',
  'Not interested': 'Review the actual reason; respect opt-outs and genuine refusals.',
}

r.post('/recovery/decision', (req, res) => {
  const b = req.body || {}
  if (!b.company_id || !b.status) return res.status(400).json({ error: 'company_id and status required' })
  const info = db.prepare('INSERT INTO recovery_decisions (company_id,call_log_id,status,notes) VALUES (?,?,?,?)')
    .run(b.company_id, b.call_log_id || null, b.status, b.notes || null)
  res.json(db.prepare('SELECT * FROM recovery_decisions WHERE id=?').get(info.lastInsertRowid))
})

r.get('/recovery/decisions/:companyId', (req, res) => {
  res.json(db.prepare('SELECT * FROM recovery_decisions WHERE company_id=? ORDER BY decided_at DESC').all(req.params.companyId))
})

r.get('/recovery', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies').all()
  const queue = []
  for (const c of companies) {
    const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC').all(c.id)
    const last = calls[0]
    const outcome = (last?.outcome || c.last_outcome || '').toLowerCase()
    const reasons = []
    for (const k of Object.keys(KEYWORDS)) {
      if (outcome.includes(k.toLowerCase())) reasons.push(k)
    }
    // also recovery if has touches but no green, and no open followup
    const openFu = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE company_id=? AND status='Open'").get(c.id).c
    const isRecovery = reasons.length > 0 || (c.touch_count > 0 && c.traffic_light !== 'Green' && openFu === 0)
    if (!isRecovery) continue
    if (c.traffic_light === 'Red' && (c.restriction_reason || '').toLowerCase().includes('opt-out')) continue
    const rec = reasons.length ? reasons.map(k => KEYWORDS[k]).join(' ') : 'Review history and re-engage with a 2027 planning angle.'
    // scope: service-specific vs overall refusal
    let scope = 'Overall'
    if (outcome.includes('website')) scope = 'Service-specific (website)'
    else if (outcome.includes('agency')) scope = 'Service-specific (agency)'
    else if (outcome.includes('seo') || outcome.includes('ppc')) scope = 'Service-specific (SEO/PPC)'
    const decisions = db.prepare('SELECT status FROM recovery_decisions WHERE company_id=? ORDER BY decided_at DESC LIMIT 1').get(c.id)
    queue.push({
      company: c, last_call: last || null,
      detected: reasons.length ? reasons : ['Dormant'],
      scope,
      decision: decisions ? decisions.status : null,
      recommended_opening: rec,
      next_action: c.next_action || 'Re-engage and qualify.',
    })
  }
  // sort: amber first, then by touch count desc
  queue.sort((a, b) => {
    const rank = { Amber: 0, Green: 1, Red: 2 }
    return (rank[a.company.traffic_light] ?? 3) - (rank[b.company.traffic_light] ?? 3) || (b.company.touch_count - a.company.touch_count)
  })
  res.json(queue)
})
export default r
