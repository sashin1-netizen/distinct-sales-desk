// Google Sheets sync — read + write with safeguards
import { db } from '../db.js'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import * as composio from './composio.js'

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_ID || '1w2w2HabMQ0DNukpETongyOy85MH8uEFI7Qntt4bBXLE'
const SHEET_NAME = process.env.GOOGLE_SHEETS_TAB || 'Leads'
const HEADER_ROW = 10

// Legal suffixes to strip during normalisation
const LEGAL_SUFFIXES = /\b(llp|ltd|limited|plc|inc|incorporated|llc|llc\.|co\.?\s*ltd|&\s*co|and\s*co)\b\.?/gi

function getServiceAccount() {
  const envJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (envJson) return JSON.parse(envJson)
  const keyPath = join(process.cwd(), 'data', 'sheets-service-account.json')
  if (existsSync(keyPath)) return JSON.parse(readFileSync(keyPath, 'utf8'))
  return null
}

// Provider selection: service account takes priority, then Composio
export function getProvider() {
  if (getServiceAccount()) return 'service_account'
  if (composio.isConfigured()) return 'composio'
  return null
}

export function getSpreadsheetId() {
  return process.env.GOOGLE_SHEETS_ID || '1w2w2HabMQ0DNukpETongyOy85MH8uEFI7Qntt4bBXLE'
}

// Composio session cache
let composioSessionId = null
async function getComposioSession() {
  if (composioSessionId) return composioSessionId
  const session = await composio.createSession('sheets-sync')
  composioSessionId = session?.session_id || session?.id || session?.sessionId || session?.data?.session_id || null
  if (!composioSessionId) throw new Error('Composio session creation returned no session id: ' + JSON.stringify(session))
  return composioSessionId
}

async function getAccessToken(scope = 'https://www.googleapis.com/auth/spreadsheets') {
  const sa = getServiceAccount()
  if (!sa) throw new Error('No Google service account configured. Set GOOGLE_SERVICE_ACCOUNT_JSON or place data/sheets-service-account.json')
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'RS256', typ: 'JWT' }
  const claim = {
    iss: sa.client_email,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }
  const { createSign } = await import('crypto')
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const unsigned = b64(header) + '.' + b64(claim)
  const sign = createSign('RSA-SHA256')
  sign.update(unsigned)
  const sig = sign.sign(sa.private_key, 'base64url')
  const jwt = unsigned + '.' + sig

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  })
  if (!res.ok) throw new Error('Failed to get Google access token: ' + await res.text())
  const data = await res.json()
  return data.access_token
}

export async function readSheet(range, scope) {
  const provider = getProvider()
  if (provider === 'composio') {
    const sid = await getComposioSession()
    const res = await composio.executeTool(sid, 'GOOGLESHEETS_VALUES_GET', { spreadsheet_id: SPREADSHEET_ID, range })
    const values = res?.data?.values || res?.result?.values || res?.values || (Array.isArray(res?.data) ? res.data : []) || []
    return values
  }
  const token = await getAccessToken(scope)
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(range)}`
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } })
  if (!res.ok) throw new Error('Sheets read failed: ' + await res.text())
  const data = await res.json()
  return data.values || []
}

export async function readLeadsHeaders() {
  const rows = await readSheet(`${SHEET_NAME}!A${HEADER_ROW}:BF${HEADER_ROW}`)
  return rows[0] || []
}

export async function readLeadsData(startRow = HEADER_ROW + 1, endRow = HEADER_ROW + 5000) {
  const rows = await readSheet(`${SHEET_NAME}!A${startRow}:BF${endRow}`)
  return rows
}

// Normalise company name for matching
export function normaliseName(name) {
  if (!name) return ''
  let n = String(name).toLowerCase().trim()
  // Remove legal suffixes
  n = n.replace(LEGAL_SUFFIXES, '')
  // Remove punctuation
  n = n.replace(/[^\w\s]/g, '')
  // Collapse whitespace
  n = n.replace(/\s+/g, ' ').trim()
  return n
}

// Extract domain from website URL
export function extractDomain(url) {
  if (!url) return null
  try {
    const u = new URL(url.startsWith('http') ? url : 'https://' + url)
    return u.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

// Convert 0-based column index to Excel column letter (A, B, ..., Z, AA, AB, ..., BF, ...)
export function indexToColumnLetter(index) {
  let result = ''
  let n = index + 1  // convert to 1-based
  while (n > 0) {
    n--
    result = String.fromCharCode(65 + (n % 26)) + result
    n = Math.floor(n / 26)
  }
  return result
}

// Find the row number for a firm by name
export async function findRowByName(name) {
  const headers = await readLeadsHeaders()
  const rows = await readLeadsData(HEADER_ROW + 1, HEADER_ROW + 5000)
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0] && rows[i][0].trim().toLowerCase() === name.trim().toLowerCase()) {
      return { rowNum: HEADER_ROW + 1 + i, row: rows[i], headers }
    }
  }
  return null
}

// Read a single firm's row
export async function readFirmRow(name) {
  const found = await findRowByName(name)
  if (!found) return null
  const mapped = mapRowToCompany(found.row, found.headers)
  return { ...mapped, rowNum: found.rowNum, raw: found.row, headers: found.headers }
}

export function mapRowToCompany(row, headers) {
  const idx = (name) => headers.findIndex(h => (h || '').trim().toLowerCase() === name.trim().toLowerCase())
  const get = (name) => { const i = idx(name); return i >= 0 ? (row[i] || null) : null }
  return {
    name: get('Business Name '),
    website: get('Website'),
    location: get('Location'),
    contact_name: get('Contact Name '),
    contact_title: get('Position'),
    contact_phone_mobile: get('Mob Phone '),
    contact_phone_main: get('Business Phone '),
    contact_email: get('Email'),
    notes: get('Notes'),
    traffic_light: (get('Heat') || '').includes('GREEN') ? 'Green' : (get('Heat') || '').includes('RED') ? 'Red' : 'Amber',
    last_outcome: get('Last Call Outcome'),
    touch_count: parseInt(get('Touch Count') || '0', 10) || 0,
    last_verified: get('Research Evidence / Date'),
    qualification_status: get('Pipeline Stage') || 'Unqualified',
    calling_restrictions: get('Lifecycle Mode') || null,
    next_action: get('Final Next Action') || get('Next Best Action'),
    growth_signals: get('Primary Signal(s)'),
    heat: get('Heat'),
    pipeline_stage: get('Pipeline Stage'),
    master_outcome: get('Master Outcome'),
    follow_up_date: get('Follow-up Date'),
    last_call_date: get('Last Call Date'),
    touch_count_raw: get('Touch Count'),
    website_checked: get('Website Checked? '),
    appointment_set: get('Appointment Set '),
    icp_territory: get('ICP / Territory Fit'),
    bs_total: get('BS Total /15'),
    wp_total: get('WP Total /15'),
    combined_score: get('Combined Score /30'),
    primary_signals: get('Primary Signal(s)'),
    pain_summary: get('Pain Summary'),
    research_evidence: get('Research Evidence / Date'),
    research_status: get('Research Status'),
    trigger_recency: get('Trigger Recency'),
    evidence_confidence: get('Evidence Confidence'),
    contact_confidence: get('Contact Confidence'),
    call_angle: get('Call Angle'),
    next_best_action: get('Next Best Action'),
    outcome_override: get('Outcome Override'),
    outcome_detail: get('Outcome Detail'),
    meeting_date: get('Meeting Date / Time'),
    meeting_result: get('Meeting Result'),
    lifecycle_mode: get('Lifecycle Mode'),
    auto_outcome: get('Auto Outcome'),
    baseline_outcome: get('Baseline Outcome'),
    action_mode: get('Action Mode'),
    next_action_override: get('Next Action Override'),
    auto_next_action: get('Auto Next Action'),
    final_next_action: get('Final Next Action'),
    next_eligible_override: get('Next Eligible Override'),
  }
}

// Match a spreadsheet record to an internal company record
export function matchCompany(sheetRecord, internalCompanies) {
  // Hierarchy: persistent ID > website domain > normalised name + evidence > manual review

  // 1. Check if we have a stored external ID
  // (handled by caller — checks account_id field)

  // 2. Website domain match
  const sheetDomain = extractDomain(sheetRecord.website)
  if (sheetDomain) {
    const domainMatch = internalCompanies.find(c => {
      const cDomain = extractDomain(c.website)
      return cDomain && cDomain === sheetDomain
    })
    if (domainMatch) return { company: domainMatch, confidence: 'high', method: 'website_domain' }
  }

  // 3. Normalised name match
  const sheetNorm = normaliseName(sheetRecord.name)
  if (sheetNorm) {
    const nameMatches = internalCompanies.filter(c => normaliseName(c.name) === sheetNorm)
    if (nameMatches.length === 1) return { company: nameMatches[0], confidence: 'high', method: 'normalised_name' }
    if (nameMatches.length > 1) return { company: null, confidence: 'ambiguous', method: 'normalised_name', candidates: nameMatches }
  }

  // 4. Fuzzy name match (contains)
  if (sheetNorm && sheetNorm.length > 3) {
    const fuzzyMatches = internalCompanies.filter(c => {
      const cNorm = normaliseName(c.name)
      return cNorm.includes(sheetNorm) || sheetNorm.includes(cNorm)
    })
    if (fuzzyMatches.length === 1) return { company: fuzzyMatches[0], confidence: 'medium', method: 'fuzzy_name' }
    if (fuzzyMatches.length > 1) return { company: null, confidence: 'ambiguous', method: 'fuzzy_name', candidates: fuzzyMatches }
  }

  return { company: null, confidence: 'none', method: 'no_match' }
}

// Detailed preview of what would be imported
export async function previewImport(startRow = HEADER_ROW + 1, endRow = HEADER_ROW + 5000) {
  const headers = await readLeadsHeaders()
  const rows = await readLeadsData(startRow, endRow)
  const internalCompanies = db.prepare('SELECT * FROM companies').all()
  const internalContacts = db.prepare('SELECT * FROM contacts').all()

  const result = {
    totalSpreadsheetRecords: 0,
    newFirms: [],
    existingFirmsMatched: [],
    newContacts: [],
    existingContactsMatched: [],
    potentialDuplicates: [],
    ambiguousMatches: [],
    recordsRequiringReview: [],
    recordsSkipped: [],
    missingRequiredFields: [],
    mappingErrors: [],
    protectedRecords: [],
    summary: { newFirms: 0, existingFirms: 0, newContacts: 0, existingContacts: 0, duplicates: 0, ambiguous: 0, skipped: 0, errors: 0 },
  }

  for (const row of rows) {
    if (!row || row.length === 0 || !row[0] || !row[0].trim()) continue
    result.totalSpreadsheetRecords++
    const mapped = mapRowToCompany(row, headers)

    // Check required fields
    if (!mapped.name || !mapped.name.trim()) {
      result.missingRequiredFields.push({ row: rows.indexOf(row) + startRow, field: 'Business Name', value: null })
      result.summary.errors++
      continue
    }

    // Match company
    const match = matchCompany(mapped, internalCompanies)

    if (match.confidence === 'ambiguous') {
      result.ambiguousMatches.push({ sheetRecord: mapped, candidates: match.candidates.map(c => c.name), method: match.method })
      result.summary.ambiguous++
      continue
    }

    if (match.confidence === 'none') {
      result.newFirms.push(mapped)
      result.summary.newFirms++
    } else {
      result.existingFirmsMatched.push({ sheetRecord: mapped, internalRecord: match.company, method: match.method, confidence: match.confidence })
      result.summary.existingFirms++
    }

    // Check protected records
    const company = match.company
    if (company && (company.calling_restrictions || '').toUpperCase().includes('BLOCKED') ||
        (company.calling_restrictions || '').toUpperCase().includes('OPT-OUT') ||
        (company.qualification_status || '').toUpperCase().includes('OPT-OUT')) {
      result.protectedRecords.push({ name: mapped.name, restriction: company.calling_restrictions })
    }

    // Check for blank incoming values that would overwrite populated data
    if (company) {
      const blankOverwriteFields = []
      for (const [field, value] of Object.entries(mapped)) {
        if (value === null || value === '' || value === undefined) {
          if (company[field] && company[field] !== '') {
            blankOverwriteFields.push(field)
          }
        }
      }
      if (blankOverwriteFields.length > 0) {
        result.recordsRequiringReview.push({ name: mapped.name, reason: 'blank incoming values would overwrite populated data', fields: blankOverwriteFields })
      }
    }

    // Match contact
    if (mapped.contact_name) {
      const existingContact = internalContacts.find(c =>
        c.company_id === (company ? company.id : null) &&
        c.name && c.name.trim().toLowerCase() === mapped.contact_name.trim().toLowerCase()
      )
      if (existingContact) {
        result.existingContactsMatched.push({ name: mapped.contact_name, company: mapped.name })
        result.summary.existingContacts++
      } else {
        result.newContacts.push({ name: mapped.contact_name, company: mapped.name, title: mapped.contact_title, email: mapped.contact_email })
        result.summary.newContacts++
      }
    }
  }

  return result
}

// Write a single cell to Google Sheets
export async function writeCell(range, value) {
  const provider = getProvider()
  if (provider === 'composio') {
    const sid = await getComposioSession()
    const res = await composio.executeTool(sid, 'GOOGLESHEETS_VALUES_UPDATE', { spreadsheet_id: SPREADSHEET_ID, range, values: [[value]] })
    return res
  }
  const token = await getAccessToken('https://www.googleapis.com/auth/spreadsheets')
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`
  const res = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ values: [[value]] }),
  })
  if (!res.ok) throw new Error('Sheets write failed: ' + await res.text())
  return res.json()
}

// Append to a cell (read existing, append new text)
export async function appendToCell(range, newText) {
  const token = await getAccessToken('https://www.googleapis.com/auth/spreadsheets')
  const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(range)}`
  const readRes = await fetch(readUrl, { headers: { Authorization: 'Bearer ' + token } })
  const readData = await readRes.json()
  const existing = (readData.values && readData.values[0] && readData.values[0][0]) || ''
  const updated = existing ? existing + '\n\n' + newText : newText
  return writeCell(range, updated)
}

// Detect conflicts between local and remote
export function detectConflicts(localRecord, remoteRecord) {
  const conflicts = []
  const fields = ['name', 'website', 'location', 'contact_name', 'contact_email', 'traffic_light', 'qualification_status', 'next_action', 'touch_count']
  for (const f of fields) {
    if (localRecord[f] !== undefined && remoteRecord[f] !== undefined && localRecord[f] !== remoteRecord[f] && localRecord[f] !== null && remoteRecord[f] !== null && localRecord[f] !== '' && remoteRecord[f] !== '') {
      conflicts.push({ field: f, local: localRecord[f], remote: remoteRecord[f] })
    }
  }
  return conflicts
}

// Record sync operation to log
export function logSync(entity, entityId, externalId, action, oldValue, newValue, result, error) {
  db.prepare('INSERT INTO sync_log (entity, entity_id, external_id, action, old_value, new_value, result, error) VALUES (?,?,?,?,?,?,?,?)')
    .run(entity, entityId, externalId, action, oldValue ? JSON.stringify(oldValue) : null, newValue ? JSON.stringify(newValue) : null, result, error)
}

export function logConflict(entity, entityId, externalId, field, localValue, remoteValue) {
  db.prepare('INSERT INTO sync_conflicts (entity, entity_id, external_id, field, local_value, remote_value) VALUES (?,?,?,?,?,?)')
    .run(entity, entityId, externalId, field, String(localValue), String(remoteValue))
}

export function logError(operation, entity, entityId, error) {
  db.prepare('INSERT INTO sync_errors (operation, entity, entity_id, error) VALUES (?,?,?,?)')
    .run(operation, entity, entityId, error)
}

// Preview changes before writing (returns what would change)
export async function previewWriteBack(companyId, changes) {
  const company = db.prepare('SELECT * FROM companies WHERE id=?').get(companyId)
  if (!company) throw new Error('Company not found')
  const remote = await readFirmRow(company.name)
  if (!remote) throw new Error('Firm not found in Google Sheets')
  const conflicts = detectConflicts(company, remote)
  const preview = {
    company: company.name,
    rowNum: remote.rowNum,
    changes: [],
    conflicts,
    blocked: conflicts.length > 0,
  }
  for (const [field, value] of Object.entries(changes)) {
    preview.changes.push({ field, oldValue: company[field], newValue: value, remoteValue: remote[field] })
  }
  return preview
}

// Execute write-back (after preview approval)
export async function executeWriteBack(companyId, changes, approved = false, approvedBy = 'user') {
  if (!approved) throw new Error('Write-back requires explicit approval')
  const company = db.prepare('SELECT * FROM companies WHERE id=?').get(companyId)
  if (!company) throw new Error('Company not found')
  const remote = await readFirmRow(company.name)
  if (!remote) throw new Error('Firm not found in Google Sheets')

  // Check protected fields
  const protectedFields = ['master_outcome', 'calling_restrictions', 'lifecycle_mode']
  const protectedValues = ['MEETING', 'OPT-OUT', 'BLOCKED', 'NI', 'NOT INTERESTED']
  for (const [field, value] of Object.entries(changes)) {
    if (protectedFields.includes(field)) {
      const currentRemote = remote[field]
      if (protectedValues.some(pv => String(currentRemote || '').toUpperCase().includes(pv))) {
        throw new Error(`Cannot overwrite protected field: ${field} = ${currentRemote}`)
      }
    }
  }

  // Detect conflicts
  const conflicts = detectConflicts(company, remote)
  if (conflicts.length > 0) {
    for (const c of conflicts) logConflict('company', companyId, company.name, c.field, c.local, c.remote)
    throw new Error('Conflicts detected. Resolve before writing. Conflicts: ' + JSON.stringify(conflicts))
  }

  // Map app fields to sheet columns
  const fieldToColumn = {
    last_outcome: 'Last Call Outcome',
    touch_count: 'Touch Count',
    next_action: 'Final Next Action',
    qualification_status: 'Pipeline Stage',
    follow_up_date: 'Follow-up Date',
    notes: 'Notes',
    traffic_light: 'Heat',
  }

  const headers = remote.headers
  const txnId = `txn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const changesArray = []
  const results = []

  // Build changes array with all field info
  for (const [field, value] of Object.entries(changes)) {
    const colName = fieldToColumn[field]
    if (!colName) { results.push({ field, status: 'skipped', reason: 'no column mapping' }); continue }
    const colIdx = headers.findIndex(h => (h || '').trim().toLowerCase() === colName.trim().toLowerCase())
    if (colIdx < 0) { results.push({ field, status: 'skipped', reason: 'column not found' }); continue }
    const colLetter = indexToColumnLetter(colIdx)
    const range = `${SHEET_NAME}!${colLetter}${remote.rowNum}`
    const oldValue = remote.raw[colIdx]
    changesArray.push({ field, colName, colIdx, colLetter, range, oldValue, newValue: value })
  }

  // Store transaction before executing
  db.prepare('INSERT INTO sync_transactions (id, entity, entity_id, external_id, changes_json, approved_by, approved_at, status) VALUES (?,?,?,?,?,?,?,?)')
    .run(txnId, 'company', companyId, company.name, JSON.stringify(changesArray), approvedBy, new Date().toISOString(), 'executing')

  // Execute writes one at a time
  let allSuccess = true
  for (const change of changesArray) {
    try {
      await writeCell(change.range, change.newValue)
      // verify
      const verifyRows = await readSheet(`${SHEET_NAME}!${change.colLetter}${remote.rowNum}:${change.colLetter}${remote.rowNum}`)
      const verifiedValue = verifyRows[0] ? verifyRows[0][0] : null
      const success = String(verifiedValue) === String(change.newValue)
      change.verified = success
      change.verifiedValue = verifiedValue
      logSync('company', companyId, company.name, 'update', { [change.field]: change.oldValue }, { [change.field]: change.newValue }, success ? 'success' : 'verify_failed', success ? null : 'Value mismatch after write')
      results.push({ field: change.field, status: success ? 'success' : 'verify_failed', oldValue: change.oldValue, newValue: change.newValue, verifiedValue })
      if (!success) { allSuccess = false; logError('write_back', 'company', companyId, `Verify failed for ${change.field}: expected ${change.newValue}, got ${verifiedValue}`) }
    } catch (e) {
      change.verified = false
      change.error = e.message
      allSuccess = false
      logSync('company', companyId, company.name, 'update', { [change.field]: change.oldValue }, { [change.field]: change.newValue }, 'error', e.message)
      logError('write_back', 'company', companyId, e.message)
      results.push({ field: change.field, status: 'error', error: e.message })
      // Stop on first error
      break
    }
  }

  // Update transaction status
  const status = allSuccess ? 'completed' : 'partial'
  db.prepare('UPDATE sync_transactions SET status=?, executed_at=?, verified=? WHERE id=?')
    .run(status, new Date().toISOString(), allSuccess ? 1 : 0, txnId)

  return { transactionId: txnId, company: company.name, rowNum: remote.rowNum, results, status }
}

// Rollback a sync operation by restoring old value
export async function rollbackSync(txnId) {
  // Look up transaction by ID
  const txn = db.prepare('SELECT * FROM sync_transactions WHERE id=?').get(txnId)
  if (!txn) throw new Error('Transaction not found: ' + txnId)
  if (txn.rolled_back) throw new Error('Transaction already rolled back')
  if (txn.status !== 'completed' && txn.status !== 'partial') throw new Error('Can only rollback completed or partial transactions')

  const changes = JSON.parse(txn.changes_json || '[]')
  if (changes.length === 0) throw new Error('No changes to rollback')

  const company = db.prepare('SELECT * FROM companies WHERE id=?').get(txn.entity_id)
  if (!company) throw new Error('Company not found')
  const remote = await readFirmRow(company.name)
  if (!remote) throw new Error('Firm not found in Google Sheets')

  const fieldToColumn = {
    last_outcome: 'Last Call Outcome',
    touch_count: 'Touch Count',
    next_action: 'Final Next Action',
    qualification_status: 'Pipeline Stage',
    follow_up_date: 'Follow-up Date',
    notes: 'Notes',
    traffic_light: 'Heat',
  }

  const results = []
  let allRestored = true
  let hasConflict = false

  // Restore each field in reverse order
  for (let i = changes.length - 1; i >= 0; i--) {
    const change = changes[i]
    const colIdx = remote.headers.findIndex(h => (h || '').trim().toLowerCase() === change.colName.trim().toLowerCase())
    if (colIdx < 0) {
      results.push({ field: change.field, status: 'error', error: 'Column not found in sheet' })
      allRestored = false
      continue
    }
    const colLetter = indexToColumnLetter(colIdx)
    const range = `${SHEET_NAME}!${colLetter}${remote.rowNum}`

    // Read current value
    let currentVal
    try {
      const verifyRows = await readSheet(`${SHEET_NAME}!${colLetter}${remote.rowNum}:${colLetter}${remote.rowNum}`)
      currentVal = verifyRows[0] ? verifyRows[0][0] : null
    } catch (e) {
      results.push({ field: change.field, status: 'error', error: 'Failed to read current value: ' + e.message })
      allRestored = false
      continue
    }

    // Check if current value still matches what we wrote (no human edit since)
    if (String(currentVal) !== String(change.newValue)) {
      // Conflict — human may have edited since our write
      results.push({ field: change.field, status: 'conflict', currentValue: currentVal, expectedValue: change.newValue, oldValue: change.oldValue, message: 'Cell was modified since our write. Rollback skipped to preserve human edits.' })
      hasConflict = true
      continue
    }

    // Restore old value
    try {
      await writeCell(range, change.oldValue)
      // Verify restoration
      const verifyRows = await readSheet(`${SHEET_NAME}!${colLetter}${remote.rowNum}:${colLetter}${remote.rowNum}`)
      const restoredVal = verifyRows[0] ? verifyRows[0][0] : null
      const success = String(restoredVal) === String(change.oldValue)
      logSync('company', txn.entity_id, company.name, 'rollback', { [change.field]: change.newValue }, { [change.field]: change.oldValue }, success ? 'success' : 'verify_failed', success ? null : 'Restored value mismatch')
      results.push({ field: change.field, status: success ? 'restored' : 'verify_failed', oldValue: change.oldValue, restoredValue: restoredVal })
      if (!success) allRestored = false
    } catch (e) {
      results.push({ field: change.field, status: 'error', error: e.message })
      allRestored = false
      logError('rollback', 'company', txn.entity_id, e.message)
    }
  }

  // Update transaction status
  const rollbackStatus = hasConflict ? 'partial' : (allRestored ? 'rolled_back' : 'partial')
  db.prepare('UPDATE sync_transactions SET rolled_back=1, rolled_back_at=?, status=? WHERE id=?')
    .run(new Date().toISOString(), rollbackStatus, txnId)

  return {
    transactionId: txnId,
    company: company.name,
    rowNum: remote.rowNum,
    results,
    allRestored,
    hasConflict,
    status: rollbackStatus,
  }
}

// Also keep backward-compatible rollback by sync log ID
export async function rollbackSyncByLogId(syncLogId) {
  const log = db.prepare('SELECT * FROM sync_log WHERE id=?').get(syncLogId)
  if (!log) throw new Error('Sync log entry not found')
  // Find the transaction that contains this sync log entry
  // For now, just report that transaction-based rollback should be used
  throw new Error('Use transaction-based rollback. Pass a transaction ID instead of a sync log ID.')
}

// Controlled import with transaction
export async function executeImport(startRow = HEADER_ROW + 1, endRow = HEADER_ROW + 5000, batchId = null) {
  const headers = await readLeadsHeaders()
  const rows = await readLeadsData(startRow, endRow)
  const internalCompanies = db.prepare('SELECT * FROM companies').all()
  const internalContacts = db.prepare('SELECT * FROM contacts').all()

  const batch = batchId || `batch-${Date.now()}`
  const results = { batchId: batch, inserted: 0, updated: 0, skipped: 0, failed: 0, errors: [] }

  // Validate headers
  const expectedHeaders = ['Business Name ', 'Website', 'Website Checked? ', 'Contact Name ', 'Position', 'Mob Phone ', 'Business Phone ', 'Email']
  for (const eh of expectedHeaders) {
    if (!headers.includes(eh)) {
      results.errors.push(`Missing expected header: ${eh}`)
    }
  }

  const importFn = db.transaction(() => {
    for (const row of rows) {
      if (!row || row.length === 0 || !row[0] || !row[0].trim()) continue
      const mapped = mapRowToCompany(row, headers)
      if (!mapped.name || !mapped.name.trim()) {
        results.skipped++
        continue
      }

      try {
        const match = matchCompany(mapped, internalCompanies)
        if (match.confidence === 'ambiguous') {
          results.skipped++
          results.errors.push(`Ambiguous match for ${mapped.name}: ${match.candidates.map(c => c.name).join(', ')}`)
          continue
        }

        if (match.company) {
          // Update existing (only non-blank values, never overwrite protected)
          const company = match.company
          const updates = {}
          // Only update fields that are non-blank and not protected
          if (mapped.website && mapped.website !== company.website) updates.website = mapped.website
          if (mapped.location && mapped.location !== company.location) updates.location = mapped.location
          if (mapped.last_outcome && mapped.last_outcome !== company.last_outcome) updates.last_outcome = mapped.last_outcome
          if (mapped.touch_count > 0 && mapped.touch_count !== company.touch_count) updates.touch_count = mapped.touch_count
          if (mapped.qualification_status && mapped.qualification_status !== 'Unqualified' && mapped.qualification_status !== company.qualification_status) updates.qualification_status = mapped.qualification_status
          if (mapped.next_action && mapped.next_action !== company.next_action) updates.next_action = mapped.next_action
          if (mapped.growth_signals && mapped.growth_signals !== company.growth_signals) updates.growth_signals = mapped.growth_signals

          // Check protected
          const isProtected = (company.calling_restrictions || '').toUpperCase().includes('BLOCKED') ||
            (company.calling_restrictions || '').toUpperCase().includes('OPT-OUT') ||
            (company.qualification_status || '').toUpperCase().includes('OPT-OUT')
          if (isProtected) {
            results.skipped++
            continue
          }

          if (Object.keys(updates).length > 0) {
            const setClauses = Object.keys(updates).map(k => `${k}=?`).join(',')
            const vals = [...Object.values(updates), company.id]
            db.prepare(`UPDATE companies SET ${setClauses}, updated_at=datetime('now') WHERE id=?`).run(...vals)
            logSync('company', company.id, mapped.name, 'import_update', null, updates, 'success', null)
            results.updated++
          } else {
            results.skipped++
          }
        } else {
          // Insert new company
          db.prepare(`INSERT INTO companies (name, website, location, traffic_light, last_outcome, touch_count, qualification_status, calling_restrictions, next_action, growth_signals, notes, last_verified, account_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .run(mapped.name, mapped.website, mapped.location, mapped.traffic_light, mapped.last_outcome, mapped.touch_count, mapped.qualification_status, mapped.calling_restrictions, mapped.next_action, mapped.growth_signals, mapped.notes, mapped.last_verified, `gs-${mapped.name}`)
          const newId = db.prepare('SELECT last_insert_rowid() as id').get().id
          logSync('company', newId, mapped.name, 'import_insert', null, mapped, 'success', null)
          results.inserted++

          // Insert contact if present
          if (mapped.contact_name) {
            db.prepare('INSERT INTO contacts (company_id, name, title, email, phone_direct, phone_main) VALUES (?,?,?,?,?,?)')
              .run(newId, mapped.contact_name, mapped.contact_title, mapped.contact_email, mapped.contact_phone_mobile, mapped.contact_phone_main)
          }
        }
      } catch (e) {
        results.failed++
        results.errors.push(`${mapped.name}: ${e.message}`)
        logError('import', 'company', null, `${mapped.name}: ${e.message}`)
      }
    }
  })

  try {
    importFn()
  } catch (e) {
    results.errors.push('Transaction failed: ' + e.message)
  }

  return results
}

export function isConfigured() {
  return getProvider() !== null
}

export function getSyncLog(limit = 50) {
  return db.prepare('SELECT * FROM sync_log ORDER BY created_at DESC LIMIT ?').all(limit)
}

export function getConflicts(status = 'open') {
  return db.prepare('SELECT * FROM sync_conflicts WHERE status=? ORDER BY created_at DESC').all(status)
}

export function getErrors(resolved = 0) {
  return db.prepare('SELECT * FROM sync_errors WHERE resolved=? ORDER BY created_at DESC').all(resolved)
}

export function getTransaction(txnId) {
  const txn = db.prepare('SELECT * FROM sync_transactions WHERE id=?').get(txnId)
  if (!txn) return null
  return { ...txn, changes: JSON.parse(txn.changes_json || '[]') }
}

export function getTransactions(limit = 50) {
  return db.prepare('SELECT * FROM sync_transactions ORDER BY created_at DESC LIMIT ?').all(limit).map(t => ({ ...t, changes: JSON.parse(t.changes_json || '[]') }))
}

// Integration monitoring
export function getMonitoringStatus() {
  const lastRead = db.prepare("SELECT * FROM sync_log WHERE action='import_insert' OR action='import_update' ORDER BY created_at DESC LIMIT 1").get()
  const lastWrite = db.prepare("SELECT * FROM sync_log WHERE action='update' ORDER BY created_at DESC LIMIT 1").get()
  const lastError = db.prepare("SELECT * FROM sync_errors WHERE resolved=0 ORDER BY created_at DESC LIMIT 1").get()
  const totalRead = db.prepare("SELECT COUNT(*) c FROM sync_log WHERE action LIKE 'import_%'").get().c
  const totalUpdated = db.prepare("SELECT COUNT(*) c FROM sync_log WHERE action='update' AND result='success'").get().c
  const totalFailed = db.prepare("SELECT COUNT(*) c FROM sync_errors WHERE resolved=0").get().c
  const pendingApprovals = db.prepare("SELECT COUNT(*) c FROM sync_conflicts WHERE status='open'").get().c
  return {
    configured: isConfigured(),
    lastSuccessfulRead: lastRead ? lastRead.created_at : null,
    lastSuccessfulWriteBack: lastWrite ? lastWrite.created_at : null,
    lastError: lastError ? lastError.error : null,
    totalRecordsRead: totalRead,
    totalRecordsUpdated: totalUpdated,
    failedRecords: totalFailed,
    pendingApprovals,
  }
}
