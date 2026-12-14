import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { checkClearance, explainEligibility } from '../lib/clearance.js'

const r = Router()
r.use(requireAuth)

const STATUSES = ['Not Started', 'Research In Progress', 'Evidence Found', 'Awaiting Verification', 'Conflicting Evidence', 'Outdated Evidence', 'Qualified', 'Not Qualified', 'Research Blocked']

r.get('/research/statuses', (req, res) => res.json(STATUSES))

r.get('/research/dashboard', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) c FROM companies').get().c
  const withRecord = db.prepare('SELECT COUNT(*) c FROM research_records').get().c
  const counts = {}
  for (const s of STATUSES) {
    counts[s] = db.prepare('SELECT COUNT(*) c FROM research_records WHERE research_status=?').get(s).c
  }
  const noRecord = total - withRecord
  counts['Not Started'] = (counts['Not Started'] || 0) + noRecord

  const verifiedHeadcount = db.prepare("SELECT COUNT(*) c FROM companies WHERE employees IS NOT NULL AND employees_evidence IS NOT NULL AND employees_evidence != ''").get().c
  const missingHeadcount = db.prepare("SELECT COUNT(*) c FROM companies WHERE employees IS NULL OR employees_evidence IS NULL OR employees_evidence = ''").get().c
  const conflicting = db.prepare("SELECT COUNT(*) c FROM research_records WHERE evidence_status='Conflicting Evidence'").get().c
  const outdated = db.prepare("SELECT COUNT(*) c FROM research_records WHERE evidence_status='Outdated Evidence'").get().c
  const missingContact = db.prepare("SELECT COUNT(*) c FROM companies c LEFT JOIN contacts ct ON ct.company_id=c.id WHERE ct.id IS NULL").get().c
  const missingRole = db.prepare("SELECT COUNT(*) c FROM contacts WHERE title IS NULL OR title=''").get().c
  const missingPhone = db.prepare("SELECT COUNT(*) c FROM contacts WHERE (phone_direct IS NULL OR phone_direct='') AND (phone_main IS NULL OR phone_main='')").get().c
  const personalDDI = db.prepare("SELECT COUNT(*) c FROM contacts WHERE phone_direct IS NOT NULL AND phone_direct != ''").get().c
  const sharedOffice = db.prepare("SELECT COUNT(*) c FROM contacts WHERE (phone_direct IS NULL OR phone_direct='') AND phone_main IS NOT NULL AND phone_main != ''").get().c
  const passed = db.prepare("SELECT COUNT(*) c FROM companies WHERE qualification_status NOT IN ('Not Interested','Disqualified') AND employees IS NOT NULL AND employees_evidence IS NOT NULL AND employees_evidence != ''").get().c
  const restricted = db.prepare("SELECT COUNT(*) c FROM companies WHERE calling_restrictions IS NOT NULL AND calling_restrictions != ''").get().c
  const qualified = db.prepare("SELECT COUNT(*) c FROM research_records WHERE research_status='Qualified'").get().c

  let clearedCount = 0
  const allCompanies = db.prepare('SELECT id FROM companies').all()
  for (const co of allCompanies) {
    const cl = checkClearance(co.id)
    if (cl.eligible) clearedCount++
  }

  res.json({
    total_firms: total,
    research_records: withRecord,
    by_status: counts,
    verified_headcount: verifiedHeadcount,
    missing_headcount: missingHeadcount,
    conflicting_evidence: conflicting,
    outdated_evidence: outdated,
    missing_contact: missingContact,
    missing_role: missingRole,
    missing_phone: missingPhone,
    personal_ddi: personalDDI,
    shared_office: sharedOffice,
    passed_qualification: passed,
    restricted: restricted,
    qualified_research: qualified,
    cleared_for_calling: clearedCount,
  })
})

r.get('/research', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies ORDER BY name').all()
  const records = db.prepare('SELECT * FROM research_records').all()
  const byCompany = {}
  for (const rec of records) byCompany[rec.company_id] = rec
  const out = companies.map(c => {
    const rec = byCompany[c.id] || null
    const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(c.id)
    const primary = contacts.find(x => x.is_primary) || contacts[0] || null
    const clearance = explainEligibility(c.id)
    return {
      company: c,
      research: rec,
      research_status: rec ? rec.research_status : (c.research_status || 'Not Started'),
      contacts,
      primary_contact: primary,
      clearance,
    }
  })
  res.json(out)
})

r.get('/research/:companyId', (req, res) => {
  const companyId = Number(req.params.companyId)
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(companyId)
  if (!c) return res.status(404).json({ error: 'Company not found' })
  const rec = db.prepare('SELECT * FROM research_records WHERE company_id=?').get(companyId)
  const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(companyId)
  const clearance = explainEligibility(companyId)
  res.json({ company: c, research: rec, contacts, clearance })
})

r.post('/research/:companyId', (req, res) => {
  const companyId = Number(req.params.companyId)
  const c = db.prepare('SELECT * FROM companies WHERE id=?').get(companyId)
  if (!c) return res.status(404).json({ error: 'Company not found' })
  const b = req.body || {}

  const existing = db.prepare('SELECT id FROM research_records WHERE company_id=?').get(companyId)
  const fields = ['legal_name','website','main_office_address','location','firm_type','practice_areas','employee_headcount','headcount_source','source_url','verification_date','confidence','evidence_status','best_contact_name','contact_title','employer_attribution','role_verification_source','role_verification_date','phone_number','route_type','route_verification_source','route_verification_date','route_staffing_info','route_eligible','research_status','notes']
  if (existing) {
    const sets = []; const params = []
    for (const f of fields) { if (b[f] !== undefined) { sets.push(`${f}=?`); params.push(b[f]) } }
    sets.push("updated_at=datetime('now')")
    params.push(companyId)
    db.prepare(`UPDATE research_records SET ${sets.join(',')} WHERE company_id=?`).run(...params)
  } else {
    const cols = ['company_id', ...fields]
    const vals = [companyId, ...fields.map(f => b[f] !== undefined ? b[f] : null)]
    db.prepare(`INSERT INTO research_records (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals)
  }

  const rec = db.prepare('SELECT * FROM research_records WHERE company_id=?').get(companyId)
  const updates = {}
  if (rec.employee_headcount != null) updates.employees = rec.employee_headcount
  if (rec.headcount_source) updates.employees_evidence = rec.headcount_source + (rec.source_url ? ' (' + rec.source_url + ')' : '') + (rec.verification_date ? ' verified ' + rec.verification_date : '')
  if (rec.verification_date) updates.last_verified = rec.verification_date
  if (rec.research_status) updates.research_status = rec.research_status
  if (rec.best_contact_name) {
    const existingContact = db.prepare('SELECT * FROM contacts WHERE company_id=? AND is_primary=1').get(companyId) || db.prepare('SELECT * FROM contacts WHERE company_id=? LIMIT 1').get(companyId)
    if (existingContact) {
      db.prepare('UPDATE contacts SET name=?, title=?, phone_direct=?, phone_main=? WHERE id=?').run(
        rec.best_contact_name,
        rec.contact_title || existingContact.title,
        rec.route_type === 'personal DDI' ? rec.phone_number : existingContact.phone_direct,
        rec.route_type === 'shared office' ? rec.phone_number : existingContact.phone_main,
        existingContact.id)
    } else {
      db.prepare('INSERT INTO contacts (company_id,name,title,phone_direct,phone_main,is_primary) VALUES (?,?,?,?,?,1)').run(
        companyId, rec.best_contact_name, rec.contact_title || null,
        rec.route_type === 'personal DDI' ? rec.phone_number : null,
        rec.route_type === 'shared office' ? rec.phone_number : null)
    }
  }
  const sets = []; const params = []
  for (const k of Object.keys(updates)) { sets.push(`${k}=?`); params.push(updates[k]) }
  if (sets.length) { sets.push("updated_at=datetime('now')"); params.push(companyId); db.prepare(`UPDATE companies SET ${sets.join(',')} WHERE id=?`).run(...params) }

  const clearance = checkClearance(companyId)
  if (clearance.eligible && rec.research_status !== 'Qualified') {
    db.prepare("UPDATE research_records SET research_status='Qualified', evidence_status='Qualified', updated_at=datetime('now') WHERE company_id=?").run(companyId)
    db.prepare("UPDATE companies SET research_status='Qualified' WHERE id=?").run(companyId)
  }

  const updated = db.prepare('SELECT * FROM research_records WHERE company_id=?').get(companyId)
  const company = db.prepare('SELECT * FROM companies WHERE id=?').get(companyId)
  const clearance2 = explainEligibility(companyId)
  res.json({ ok: true, company, research: updated, clearance: clearance2 })
})

r.get('/research/:companyId/clearance', (req, res) => {
  const companyId = Number(req.params.companyId)
  const clearance = explainEligibility(companyId)
  res.json(clearance)
})

export default r