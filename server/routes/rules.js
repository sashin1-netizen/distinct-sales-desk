import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { db } from '../db.js'

const r = Router()
r.use(requireAuth)

r.get('/rules/categories', (req, res) => {
  const cats = db.prepare('SELECT DISTINCT category FROM knowledge_rules ORDER BY category').all()
  res.json(cats.map(c => c.category))
})

r.get('/rules', (req, res) => {
  const { category, mandatory } = req.query
  let sql = 'SELECT * FROM knowledge_rules WHERE status=?'
  const params = ['Active']
  if (category) { sql += ' AND category=?'; params.push(category) }
  if (mandatory !== undefined) { sql += ' AND mandatory=?'; params.push(mandatory === 'true' ? 1 : 0) }
  sql += ' ORDER BY rule_id'
  res.json(db.prepare(sql).all(...params))
})

r.get('/rules/:id', (req, res) => {
  const rule = db.prepare('SELECT * FROM knowledge_rules WHERE rule_id=?').get(req.params.id)
  if (!rule) return res.status(404).json({ error: 'not found' })
  res.json(rule)
})

export default r
