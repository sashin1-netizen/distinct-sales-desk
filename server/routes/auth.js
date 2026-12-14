import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { db } from '../db.js'
import { requireAuth, signToken } from '../middleware/auth.js'

const r = Router()
r.post('/login', (req, res) => {
  const { username, password } = req.body || {}
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(username)
  if (!u || !bcrypt.compareSync(password, u.password_hash)) return res.status(401).json({ error: 'bad credentials' })
  res.json({ token: signToken(u), user: { id: u.id, username: u.username, must_change_password: !!u.must_change_password } })
})
r.get('/me', requireAuth, (req, res) => {
  const u = db.prepare('SELECT id,username,must_change_password FROM users WHERE id=?').get(req.user.id)
  res.json({ id: u.id, username: u.username, must_change_password: !!u.must_change_password })
})
r.post('/change-password', requireAuth, (req, res) => {
  const { password } = req.body || {}
  if (!password || password.length < 6) return res.status(400).json({ error: 'too short' })
  const hash = bcrypt.hashSync(password, 10)
  db.prepare('UPDATE users SET password_hash=?, must_change_password=0 WHERE id=?').run(hash, req.user.id)
  res.json({ ok: true })
})
export default r
