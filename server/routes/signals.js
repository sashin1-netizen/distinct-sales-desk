import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
r.use(requireAuth)

// Buying signals
r.get('/signals/:companyId', (req, res) => {
  res.json(db.prepare('SELECT * FROM buying_signals WHERE company_id=? ORDER BY observed_date DESC').all(req.params.companyId))
})
r.post('/signals', (req, res) => {
  const b = req.body || {}
  if (!b.company_id) return res.status(400).json({ error: 'company_id required' })
  const info = db.prepare('INSERT INTO buying_signals (company_id,signal_type,description,evidence_url,observed_date,verified,hypothesis) VALUES (?,?,?,?,?,?,?)')
    .run(b.company_id, b.signal_type || null, b.description || null, b.evidence_url || null, b.observed_date || null, b.verified ? 1 : 0, b.hypothesis ? 1 : 0)
  res.json(db.prepare('SELECT * FROM buying_signals WHERE id=?').get(info.lastInsertRowid))
})
r.delete('/signals/:id', (req, res) => {
  db.prepare('DELETE FROM buying_signals WHERE id=?').run(req.params.id)
  res.json({ ok: true })
})

// Qualification assessments
r.get('/qualifications/:companyId', (req, res) => {
  res.json(db.prepare('SELECT * FROM qualification_assessments WHERE company_id=? ORDER BY created_at DESC').all(req.params.companyId))
})
r.post('/qualifications', (req, res) => {
  const b = req.body || {}
  if (!b.company_id) return res.status(400).json({ error: 'company_id required' })
  // classify based on simple rules
  let classification = b.classification || 'Amber'
  let reason = b.classification_reason || ''
  if (!reason) {
    if (b.growth_objectives && b.decision_authority) {
      classification = 'Amber'
      reason = 'Growth objectives and decision-maker identified; opportunity to be qualified further.'
    }
    if (b.growth_objectives && !b.decision_authority) {
      classification = 'Amber'
      reason = 'Growth objectives present but decision authority unclear.'
    }
    if (!b.growth_objectives) {
      classification = 'Red'
      reason = 'No clear growth objectives identified.'
    }
  }
  const info = db.prepare(`INSERT INTO qualification_assessments (company_id,current_position,desired_position,growth_objectives,acquisition_channels,enquiry_volume,enquiry_quality,conversion,instructed_cases,measurement,agency_performance,budget,decision_authority,timing,gap_summary,classification,classification_reason)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    b.company_id, b.current_position || null, b.desired_position || null, b.growth_objectives || null,
    b.acquisition_channels || null, b.enquiry_volume || null, b.enquiry_quality || null, b.conversion || null,
    b.instructed_cases || null, b.measurement || null, b.agency_performance || null, b.budget || null,
    b.decision_authority || null, b.timing || null, b.gap_summary || null, classification, reason)
  // update company traffic light/reason if classification differs? Keep as assessment only.
  res.json(db.prepare('SELECT * FROM qualification_assessments WHERE id=?').get(info.lastInsertRowid))
})

export default r
