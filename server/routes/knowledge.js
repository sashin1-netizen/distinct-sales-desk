import { Router } from 'express'
import multer from 'multer'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import pdfParse from 'pdf-parse'
import XLSX from 'xlsx'

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } })
const r = Router()
r.use(requireAuth)

r.get('/knowledge', (req, res) => res.json(db.prepare('SELECT id,filename,uploaded_at,length(content) as chars FROM knowledge_docs ORDER BY uploaded_at DESC').all()))
r.post('/knowledge/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' })
  let content = ''
  const name = req.file.originalname
  try {
    if (name.toLowerCase().endsWith('.pdf')) {
      const data = await pdfParse(req.file.buffer)
      content = data.text || ''
    } else if (name.toLowerCase().endsWith('.xlsx') || name.toLowerCase().endsWith('.xls')) {
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' })
      const parts = []
      for (const sh of wb.SheetNames) { parts.push('## ' + sh); parts.push(XLSX.utils.sheet_to_csv(wb.Sheets[sh])) }
      content = parts.join('\n')
    } else {
      content = req.file.buffer.toString('utf8')
    }
  } catch (e) { content = 'ERROR extracting: ' + e.message }
  const info = db.prepare('INSERT INTO knowledge_docs (filename,content) VALUES (?,?)').run(name, content)
  res.json({ id: info.lastInsertRowid, filename: name, chars: content.length })
})
r.get('/knowledge/:id', (req, res) => {
  const d = db.prepare('SELECT * FROM knowledge_docs WHERE id=?').get(req.params.id)
  if (!d) return res.status(404).json({ error: 'not found' })
  res.json(d)
})
r.delete('/knowledge/:id', (req, res) => {
  db.prepare('DELETE FROM knowledge_docs WHERE id=?').run(req.params.id)
  res.json({ ok: true })
})
r.post('/knowledge/search', (req, res) => {
  const { q } = req.body || {}
  if (!q) return res.json([])
  const like = '%' + q + '%'
  const rows = db.prepare('SELECT id,filename,substr(content,1,300) snippet FROM knowledge_docs WHERE content LIKE ? LIMIT 20').all(like)
  res.json(rows)
})
export default r
