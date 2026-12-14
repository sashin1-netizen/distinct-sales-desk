import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { db } from '../db.js'
import { checkClearance, explainEligibility } from '../lib/clearance.js'

const r = Router()
r.use(requireAuth)

r.get('/clearance/:id', (req, res) => {
  const result = explainEligibility(Number(req.params.id))
  res.json(result)
})

r.post('/clearance/check', (req, res) => {
  const { companyIds } = req.body || {}
  if (!Array.isArray(companyIds)) return res.status(400).json({ error: 'companyIds array required' })
  const results = companyIds.map(id => explainEligibility(Number(id)))
  res.json({ results, eligible: results.filter(r => r.eligible).length, blocked: results.filter(r => !r.eligible).length })
})

r.get('/clearance', (req, res) => {
  // Return all eligible companies
  const companies = db.prepare('SELECT id FROM companies').all()
  const eligible = []
  for (const c of companies) {
    const result = checkClearance(c.id)
    if (result.eligible) eligible.push({ id: c.id, name: result.company.name, touch_count: result.touch_count, remaining: result.remaining_attempts })
  }
  res.json({ eligible, count: eligible.length })
})

export default r
