import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
r.use(requireAuth)
r.get('/cases', (req, res) => res.json(db.prepare('SELECT * FROM case_studies ORDER BY id').all()))
r.post('/cases', (req, res) => {
  const b = req.body || {}
  const info = db.prepare('INSERT INTO case_studies (practice_area,problem,previous_position,intervention,result,source,approved_usage,relevant_objection) VALUES (?,?,?,?,?,?,?,?)')
    .run(b.practice_area || null, b.problem || null, b.previous_position || null, b.intervention || null, b.result || null, b.source || null, b.approved_usage || null, b.relevant_objection || null)
  res.json(db.prepare('SELECT * FROM case_studies WHERE id=?').get(info.lastInsertRowid))
})
r.put('/cases/:id', (req, res) => {
  const b = req.body || {}
  const fields = ['practice_area','problem','previous_position','intervention','result','source','approved_usage','relevant_objection']
  const sets = []; const params = []
  for (const f of fields) { if (b[f] !== undefined) { sets.push(`${f}=?`); params.push(b[f]) } }
  params.push(req.params.id)
  db.prepare(`UPDATE case_studies SET ${sets.join(',')} WHERE id=?`).run(...params)
  res.json(db.prepare('SELECT * FROM case_studies WHERE id=?').get(req.params.id))
})
r.delete('/cases/:id', (req, res) => {
  db.prepare('DELETE FROM case_studies WHERE id=?').run(req.params.id)
  res.json({ ok: true })
})
export default r
