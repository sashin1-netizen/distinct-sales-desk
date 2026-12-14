import { Router } from 'express'
import multer from 'multer'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { validateBody, schemas } from '../middleware/validate.js'
import { parse } from 'csv-parse/sync'
import { readLeadsHeaders, readLeadsData, mapRowToCompany, isConfigured, getProvider, readFirmRow, previewWriteBack, executeWriteBack, rollbackSync, getSyncLog, getConflicts, getErrors, logSync, previewImport, executeImport, getMonitoringStatus, normaliseName, extractDomain, matchCompany, indexToColumnLetter, getTransaction, getTransactions } from '../lib/sheets.js'
import { copyFileSync, readdirSync } from 'fs'
import Database from 'better-sqlite3'
import { join } from 'path'
import XLSX from 'xlsx'

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } })
const r = Router()
r.use(requireAuth)

const FIELD_MAP = {
  'account id': 'account_id', 'account_id': 'account_id', 'id': 'account_id',
  'name': 'name', 'company': 'name', 'firm': 'name', 'law firm': 'name', 'company name': 'name',
  'website': 'website', 'url': 'website',
  'location': 'location', 'city': 'location', 'town': 'location',
  'country': 'country',
  'employees': 'employees', 'headcount': 'employees', 'size': 'employees', 'staff': 'employees',
  'practice areas': 'practice_areas', 'practice_areas': 'practice_areas', 'services': 'practice_areas',
  'marketing': 'marketing_info', 'marketing info': 'marketing_info',
  'agency': 'existing_agency', 'existing agency': 'existing_agency',
  'seo': 'seo_info', 'seo info': 'seo_info',
  'ppc': 'ppc_info', 'ppc info': 'ppc_info',
  'website info': 'website_info',
  'recruitment': 'recruitment_signals', 'growth': 'growth_signals', 'growth signals': 'growth_signals',
  'source': 'source',
  'notes': 'notes',
  'touch count': 'touch_count', 'touches': 'touch_count',
  'last outcome': 'last_outcome',
  'traffic light': 'traffic_light', 'light': 'traffic_light', 'status': 'traffic_light',
  'traffic reason': 'traffic_reason', 'reason': 'traffic_reason',
  'next action': 'next_action',
  'follow up date': 'follow_up_date', 'followup date': 'follow_up_date',
  'qualification': 'qualification_status', 'qualification status': 'qualification_status',
  'restrictions': 'calling_restrictions', 'calling restrictions': 'calling_restrictions',
  'restriction reason': 'restriction_reason',
  'contact': 'contact_name', 'contact name': 'contact_name',
  'title': 'contact_title', 'job title': 'contact_title', 'role': 'contact_title',
  'email': 'contact_email',
  'phone': 'contact_phone', 'phone direct': 'contact_phone_direct', 'direct dial': 'contact_phone_direct',
  'main phone': 'contact_phone_main', 'office phone': 'contact_phone_main',
}

function mapRow(row) {
  const out = {}
  const contact = {}
  for (const [k, v] of Object.entries(row)) {
    const key = (k || '').trim().toLowerCase()
    const field = FIELD_MAP[key]
    if (!field) continue
    if (field.startsWith('contact_')) {
      const cf = field.replace('contact_', '')
      const map = { name: 'name', title: 'title', email: 'email', phone: 'phone_main', phone_direct: 'phone_direct', phone_main: 'phone_main' }
      contact[map[cf] || cf] = v
    } else {
      out[field] = (v === '' ? null : v)
    }
  }
  return { company: out, contact }
}

function importRows(rows) {
  let imported = 0, skipped = 0, duplicates = 0
  const errors = []
  const insCompany = db.prepare(`INSERT INTO companies (account_id,name,website,location,country,employees,practice_areas,marketing_info,existing_agency,seo_info,ppc_info,website_info,recruitment_signals,growth_signals,source,notes,touch_count,last_outcome,traffic_light,traffic_reason,next_action,follow_up_date,qualification_status,calling_restrictions,restriction_reason)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  const findByName = db.prepare('SELECT id FROM companies WHERE lower(name)=lower(?)')
  for (const row of rows) {
    try {
      const { company, contact } = mapRow(row)
      if (!company.name) { skipped++; continue }
      if (findByName.get(company.name)) { duplicates++; continue }
      const info = insCompany.run(
        company.account_id || null, company.name, company.website || null, company.location || null, company.country || 'United Kingdom',
        company.employees ? parseInt(company.employees, 10) || null : null,
        company.practice_areas || null, company.marketing_info || null, company.existing_agency || null,
        company.seo_info || null, company.ppc_info || null, company.website_info || null,
        company.recruitment_signals || null, company.growth_signals || null, company.source || null,
        company.notes || null, company.touch_count ? parseInt(company.touch_count, 10) || 0 : 0,
        company.last_outcome || null, company.traffic_light || 'Amber', company.traffic_reason || null,
        company.next_action || null, company.follow_up_date || null, company.qualification_status || 'Unqualified',
        company.calling_restrictions || null, company.restriction_reason || null)
      imported++
      if (contact.name) {
        db.prepare('INSERT INTO contacts (company_id,name,title,email,phone_direct,phone_main,is_primary) VALUES (?,?,?,?,?,?,1)')
          .run(info.lastInsertRowid, contact.name, contact.title || null, contact.email || null, contact.phone_direct || null, contact.phone_main || null)
      }
    } catch (e) { errors.push(String(e.message || e)) }
  }
  return { imported, skipped, duplicates, errors: errors.slice(0, 20) }
}

r.post('/import/csv', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' })
  let rows
  try { rows = parse(req.file.buffer.toString('utf8'), { columns: true, skip_empty_lines: true, trim: true }) }
  catch (e) { return res.status(400).json({ error: 'csv parse failed: ' + e.message }) }
  res.json(importRows(rows))
})

r.post('/import/xlsx', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' })
  let rows = []
  try {
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' })
    const sh = wb.SheetNames[0]
    rows = XLSX.utils.sheet_to_json(wb.Sheets[sh])
  } catch (e) { return res.status(400).json({ error: 'xlsx parse failed: ' + e.message }) }
  res.json(importRows(rows))
})

r.get('/export/csv', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies').all()
  const header = ['account_id','name','website','location','country','employees','practice_areas','marketing_info','existing_agency','seo_info','ppc_info','website_info','recruitment_signals','growth_signals','source','notes','touch_count','last_outcome','traffic_light','traffic_reason','next_action','follow_up_date','qualification_status','calling_restrictions','restriction_reason']
  const lines = [header.join(',')]
  for (const c of companies) {
    lines.push(header.map(h => {
      const v = c[h] == null ? '' : String(c[h])
      return '"' + v.replace(/"/g, '""') + '"'
    }).join(','))
  }
  res.setHeader('Content-Type', 'text/csv')
  res.setHeader('Content-Disposition', 'attachment; filename="companies.csv"')
  res.send(lines.join('\n'))
})

r.get('/export/template', (req, res) => {
  const header = ['account_id','name','website','location','country','employees','practice_areas','marketing_info','existing_agency','seo_info','ppc_info','website_info','recruitment_signals','growth_signals','source','notes','touch_count','last_outcome','traffic_light','traffic_reason','next_action','follow_up_date','qualification_status','calling_restrictions','restriction_reason','contact name','title','email','phone direct','main phone']
  res.setHeader('Content-Type', 'text/csv')
  res.setHeader('Content-Disposition', 'attachment; filename="import-template.csv"')
  res.send(header.join(',') + '\n')
})
r.post('/backup', async (req, res) => {
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const dest = join(process.cwd(), 'data', `desk.backup-${ts}.db`)
  try {
    db.pragma('wal_checkpoint(TRUNCATE)')
    await db.backup(dest)
    res.json({ ok: true, file: dest })
  } catch (e) { res.status(500).json({ error: e.message }) }
})
r.get('/backup/status', (req, res) => {
  try {
    const files = readdirSync(join(process.cwd(), 'data')).filter(f => f.startsWith('desk.backup-')).sort().reverse()
    const latest = files[0] || null
    res.json({ latest, count: files.length, lastBackupAt: latest ? latest.replace('desk.backup-', '').replace('.db', '') : null })
  } catch { res.json({ latest: null, count: 0, lastBackupAt: null }) }
})

r.get('/sheets/status', (req, res) => {
  res.json({ configured: isConfigured(), provider: getProvider(), spreadsheetId: process.env.GOOGLE_SHEETS_ID || '1w2w2HabMQ0DNukpETongyOy85MH8uEFI7Qntt4bBXLE', sheet: process.env.GOOGLE_SHEETS_TAB || 'Leads', freebuffConnected: true, freebuffAccount: 'googlesheets_hewn-groose' })
})

r.post('/sheets/sync', async (req, res) => {
  if (!isConfigured()) return res.status(400).json({ error: 'Google Sheets service account not configured. Place data/sheets-service-account.json or set GOOGLE_SERVICE_ACCOUNT_JSON.' })
  const { startRow = 11, endRow = 200, dryRun = true } = req.body || {}
  try {
    const headers = await readLeadsHeaders()
    const rows = await readLeadsData(startRow, endRow)
    const mapped = rows.map(r => mapRowToCompany(r, headers)).filter(m => m.name)
    if (dryRun) {
      return res.json({ dryRun: true, headers, count: mapped.length, sample: mapped.slice(0, 3) })
    }
    // import (skip duplicates by name)
    const findByName = db.prepare('SELECT id FROM companies WHERE lower(name)=lower(?)')
    const ins = db.prepare(`INSERT INTO companies (name,website,location,contact... ) VALUES (...)`) // placeholder
    let imported = 0, skipped = 0
    for (const m of mapped) {
      if (findByName.get(m.name)) { skipped++; continue }
      // insert company (simplified — full field mapping per docs/CRM_FIELD_MAPPING.md)
      db.prepare('INSERT INTO companies (name,website,location,traffic_light,last_outcome,touch_count,qualification_status,calling_restrictions,next_action,growth_signals,notes,last_verified) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(m.name, m.website, m.location, m.traffic_light, m.last_outcome, m.touch_count, m.qualification_status, m.calling_restrictions, m.next_action, m.growth_signals, m.notes, m.last_verified)
      imported++
    }
    res.json({ dryRun: false, imported, skipped, total: mapped.length })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

r.get('/sheets/firm/:name', async (req, res) => {
  if (!isConfigured()) return res.status(400).json({ error: 'Not configured' })
  try {
    const firm = await readFirmRow(decodeURIComponent(req.params.name))
    if (!firm) return res.status(404).json({ error: 'Firm not found' })
    res.json(firm)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/sheets/preview-writeback', async (req, res) => {
  const { companyId, changes } = req.body || {}
  if (!companyId || !changes) return res.status(400).json({ error: 'companyId and changes required' })
  try {
    const preview = await previewWriteBack(companyId, changes)
    res.json(preview)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/sheets/writeback', validateBody(schemas.writeBack), async (req, res) => {
  const { companyId, changes, approved } = req.body || {}
  if (!companyId || !changes) return res.status(400).json({ error: 'companyId and changes required' })
  if (!approved) return res.status(400).json({ error: 'Write-back requires approved=true' })
  try {
    const result = await executeWriteBack(companyId, changes, true)
    res.json(result)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/sheets/rollback', validateBody(schemas.rollback), async (req, res) => {
  const { transactionId } = req.body || {}
  if (!transactionId) return res.status(400).json({ error: 'transactionId required' })
  try {
    const result = await rollbackSync(transactionId)
    res.json(result)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.get('/sheets/transactions', (req, res) => {
  res.json(getTransactions(Number(req.query.limit) || 50))
})

r.get('/sheets/transaction/:id', (req, res) => {
  const txn = getTransaction(req.params.id)
  if (!txn) return res.status(404).json({ error: 'Transaction not found' })
  res.json(txn)
})

r.get('/sheets/column-letter/:index', (req, res) => {
  const idx = Number(req.params.index)
  if (isNaN(idx) || idx < 0 || idx > 1000) return res.status(400).json({ error: 'Invalid index' })
  res.json({ index: idx, letter: indexToColumnLetter(idx) })
})

r.get('/sheets/sync-log', (req, res) => {
  res.json(getSyncLog(Number(req.query.limit) || 50))
})

r.get('/sheets/conflicts', (req, res) => {
  res.json(getConflicts(req.query.status || 'open'))
})

r.get('/sheets/errors', (req, res) => {
  res.json(getErrors(Number(req.query.resolved) || 0))
})

r.get('/sheets/preview-import', async (req, res) => {
  if (!isConfigured()) return res.status(400).json({ error: 'Not configured' })
  const startRow = Number(req.query.startRow) || 11
  const endRow = Number(req.query.endRow) || 5000
  try {
    const preview = await previewImport(startRow, endRow)
    res.json(preview)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.post('/sheets/execute-import', async (req, res) => {
  if (!isConfigured()) return res.status(400).json({ error: 'Not configured' })
  const { startRow = 11, endRow = 5000, approved } = req.body || {}
  if (!approved) return res.status(400).json({ error: 'Import requires approved=true' })
  try {
    // Create backup first
    const { db } = await import('../db.js')
    const { default: Database } = await import('better-sqlite3')
    const ts = new Date().toISOString().replace(/[:.]/g, '-')
    const backupPath = join(process.cwd(), 'data', `desk.pre-import-${ts}.db`)
    const { mkdirSync } = await import('fs')
    const { dirname } = await import('path')
    mkdirSync(dirname(backupPath), { recursive: true })
    db.pragma('wal_checkpoint(TRUNCATE)')
    await db.backup(backupPath)
    const result = await executeImport(startRow, endRow)
    result.backupPath = backupPath
    res.json(result)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.get('/sheets/monitoring', (req, res) => {
  res.json(getMonitoringStatus())
})

r.get('/sheets/validate-headers', async (req, res) => {
  if (!isConfigured()) return res.status(400).json({ error: 'Not configured' })
  try {
    const headers = await readLeadsHeaders()
    const expected = ['Business Name ', 'Website', 'Website Checked? ', 'Contact Name ', 'Position', 'Mob Phone ', 'Business Phone ', 'Email', 'Notes', 'Appointment Set ', 'Location', 'ICP / Territory Fit', 'BS1 Growth & Hiring (0-3)', 'BS2 Leadership Change (0-3)', 'BS3 Brand / Merger / Office / Service Change (0-3)', 'BS4 Digital / Agency / Marketing Investment (0-3)', 'BS5 Commercial Momentum (0-3)', 'BS Total /15', 'WP1 Mobile UX (0-3)', 'WP2 CTA / Enquiry Journey (0-3)', 'WP3 Navigation / Content / IA (0-3)', 'WP4 Tracking / Attribution (0-3)', 'WP5 Enquiry Quality / Conversion (0-3)', 'WP Total /15', 'Combined Score /30', 'Heat', 'Primary Signal(s)', 'Pain Summary', 'Research Evidence / Date', 'Research Status', 'Trigger Recency', 'Evidence Confidence', 'Contact Confidence', 'Call Angle', 'Pipeline Stage', 'Next Best Action', 'WP1 Evidence State', 'WP2 Evidence State', 'WP3 Evidence State', 'WP4 Evidence State', 'WP5 Evidence State', 'Outcome Override', 'Master Outcome', 'Outcome Detail', 'Follow-up Date', 'Meeting Date / Time', 'Meeting Result', 'Touch Count', 'Last Call Date', 'Last Call Outcome', 'Lifecycle Mode', 'Auto Outcome', 'Baseline Outcome', 'Action Mode', 'Next Action Override', 'Auto Next Action', 'Final Next Action', 'Next Eligible Override']
    const mismatches = []
    const missing = []
    const extra = []
    for (let i = 0; i < expected.length; i++) {
      if (i >= headers.length) { missing.push({ index: i, expected: expected[i] }); continue }
      if (headers[i] !== expected[i]) mismatches.push({ index: i, expected: expected[i], actual: headers[i] })
    }
    if (headers.length > expected.length) {
      for (let i = expected.length; i < headers.length; i++) extra.push({ index: i, actual: headers[i] })
    }
    const blankHeaders = headers.filter((h, i) => !h || !h.trim()).map((h, i) => i)
    const duplicateHeaders = headers.filter((h, i) => headers.indexOf(h) !== i)
    res.json({
      totalHeaders: headers.length,
      expectedHeaders: expected.length,
      allMatch: mismatches.length === 0 && missing.length === 0 && extra.length === 0,
      mismatches,
      missing,
      extra,
      blankHeaders,
      duplicateHeaders,
      headers,
    })
  } catch (e) { res.status(500).json({ error: e.message }) }
})

r.get('/backups', (req, res) => {
  try { const files = readdirSync(join(process.cwd(), 'data')).filter(f => f.startsWith('desk.backup-')); res.json(files) }
  catch { res.json([]) }
})
r.post('/backup/restore', async (req, res) => {
  const { file, confirm } = req.body || {}
  if (!file) return res.status(400).json({ error: 'file required' })
  if (confirm !== true) return res.status(400).json({ error: 'Set confirm: true to proceed. This will replace the current database.' })
  const src = join(process.cwd(), 'data', file)
  const dest = join(process.cwd(), 'data', 'desk.db')
  try {
    // verify source first
    const testDb = new Database(src, { readonly: true })
    const count = testDb.prepare('SELECT COUNT(*) c FROM companies').get().c
    const integrity = testDb.prepare('PRAGMA integrity_check').get()
    testDb.close()
    if (integrity.integrity_check !== 'ok') return res.status(400).json({ error: 'Backup integrity check failed' })
    // backup current before restore
    const ts = new Date().toISOString().replace(/[:.]/g, '-')
    const preRestore = join(process.cwd(), 'data', `desk.pre-restore-${ts}.db`)
    db.pragma('wal_checkpoint(TRUNCATE)')
    await db.backup(preRestore)
    // close, replace, reopen not possible at runtime; copy file
    copyFileSync(src, dest)
    res.json({ ok: true, restored_from: file, pre_restore_backup: preRestore, companies: count })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

r.post('/backup/verify', (req, res) => {
  const { file } = req.body || {}
  if (!file) return res.status(400).json({ error: 'file required' })
  const path = join(process.cwd(), 'data', file)
  try {
    const testDb = new Database(path, { readonly: true })
    const count = testDb.prepare('SELECT COUNT(*) c FROM companies').get().c
    const integrity = testDb.prepare('PRAGMA integrity_check').get()
    testDb.close()
    res.json({ ok: true, file, companies: count, integrity: integrity.integrity_check })
  } catch (e) {
    res.status(500).json({ ok: false, file, error: e.message })
  }
})
export default r
