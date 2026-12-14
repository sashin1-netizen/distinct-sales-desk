import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
r.use(requireAuth)

r.get('/followups', (req, res) => {
  const status = req.query.status || 'Open'
  const rows = db.prepare(`SELECT f.*, c.name AS company_name FROM follow_ups f JOIN companies c ON c.id=f.company_id WHERE f.status=? ORDER BY f.agreed_date`).all(status)
  res.json(rows)
})
r.post('/followups', (req, res) => {
  const b = req.body || {}
  if (!b.company_id) return res.status(400).json({ error: 'company_id required' })
  const info = db.prepare('INSERT INTO follow_ups (company_id,contact_id,reason,agreed_date,next_action,priority,status) VALUES (?,?,?,?,?,?,?)')
    .run(b.company_id, b.contact_id || null, b.reason || null, b.agreed_date || null, b.next_action || null, b.priority || 'Medium', b.status || 'Open')
  res.json(db.prepare('SELECT * FROM follow_ups WHERE id=?').get(info.lastInsertRowid))
})
r.put('/followups/:id', (req, res) => {
  const b = req.body || {}
  const fields = ['reason','agreed_date','next_action','priority','status','completed_at']
  const sets = []; const params = []
  for (const f of fields) { if (b[f] !== undefined) { sets.push(`${f}=?`); params.push(b[f]) } }
  params.push(req.params.id)
  db.prepare(`UPDATE follow_ups SET ${sets.join(',')} WHERE id=?`).run(...params)
  res.json(db.prepare('SELECT * FROM follow_ups WHERE id=?').get(req.params.id))
})
r.delete('/followups/:id', (req, res) => {
  db.prepare('DELETE FROM follow_ups WHERE id=?').run(req.params.id)
  res.json({ ok: true })
})
export default r
