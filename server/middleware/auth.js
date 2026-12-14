import jwt from 'jsonwebtoken'
import { db } from '../db.js'
const SECRET = process.env.JWT_SECRET || 'distinct-desk-dev-secret'

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || ''
  const t = h.startsWith('Bearer ') ? h.slice(7) : null
  if (!t) return res.status(401).json({ error: 'unauthorized' })
  try {
    req.user = jwt.verify(t, SECRET)
    if (process.env.NODE_ENV === 'test') return next()
    const u = db.prepare('SELECT must_change_password FROM users WHERE id=?').get(req.user.id)
    if (u && u.must_change_password) {
      const isChangePw = req.method === 'POST' && req.path === '/api/change-password'
      const isRead = req.method === 'GET'
      if (!isChangePw && !isRead) {
        return res.status(403).json({ error: 'password change required', must_change_password: true })
      }
    }
    next()
  } catch { res.status(401).json({ error: 'invalid token' }) }
}

export function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '30d' })
}