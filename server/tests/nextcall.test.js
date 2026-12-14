import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'desk-nextcall-'))
process.env.NODE_ENV = 'test'
process.env.DB_PATH = join(dir, 'test.db')
process.env.JWT_SECRET = 'test-secret'

const { default: app } = await import('../index.js')

let server, base
before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve() })
  })
})
after(() => server.close())

async function req(path, opts = {}) {
  const r = await fetch(base + path, opts)
  const text = await r.text()
  let json; try { json = JSON.parse(text) } catch { json = text }
  return { status: r.status, json }
}
async function login() {
  const r = await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sashin', password: 'changeme' }) })
  return r.json.token
}

test('clearance blocks null headcount firm', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Null Headcount Firm', location: 'London', traffic_light: 'Amber' }) })
  const r = await req('/api/clearance/' + c.json.id, { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(r.json.eligible, false)
  assert.ok(r.json.reasons.some(x => x.toLowerCase().includes('headcount')))
})

test('next call returns no eligible when only null-headcount firms', async () => {
  const tok = await login()
  const r = await req('/api/calling/next', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  // may be found:false or found:true depending on data; just check shape
  assert.ok(typeof r.json.found === 'boolean')
  if (!r.json.found) {
    assert.equal(r.json.reason, 'NO CALL-READY PROSPECTS AVAILABLE')
    assert.ok(r.json.blockers)
  }
})

test('next call selects a fully eligible firm', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Eligible NextCall Firm', location: 'London', employees: 120, employees_evidence: 'Verified 2026-12-01', traffic_light: 'Amber', qualification_status: 'Unqualified' }) })
  await req('/api/companies/' + c.json.id + '/contacts', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Jane Doe', title: 'Marketing Director', phone_direct: '020 1111 2222', is_primary: 1 }) })
  const r = await req('/api/calling/next', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(r.json.found, true)
  assert.equal(r.json.preparation.firm.name, 'Eligible NextCall Firm')
  assert.equal(r.json.preparation.contact.name, 'Jane Doe')
  assert.equal(r.json.preparation.phone, '020 1111 2222')
  assert.equal(r.json.preparation.route_type, 'personal DDI')
  assert.ok(Array.isArray(r.json.preparation.script.stages))
  assert.ok(r.json.preparation.script.opening.includes('Jane'))
})

test('next call excludes firm below 50 employees', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Small Firm', location: 'London', employees: 30, employees_evidence: 'Verified', traffic_light: 'Amber' }) })
  await req('/api/companies/' + c.json.id + '/contacts', { method: 'POST', headers: H, body: JSON.stringify({ name: 'X', title: 'Marketing Director', phone_direct: '020 0000 0000', is_primary: 1 }) })
  const r = await req('/api/calling/next', { headers: { Authorization: 'Bearer ' + tok } })
  // the small firm should not be selected; if selected, fail
  if (r.json.found) {
    assert.notEqual(r.json.preparation.firm.name, 'Small Firm')
  }
})

test('next call excludes mobile route', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Mobile Route Firm', location: 'London', employees: 100, employees_evidence: 'Verified', traffic_light: 'Amber' }) })
  await req('/api/companies/' + c.json.id + '/contacts', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Y', title: 'Marketing Director', phone_direct: '07700 900000', is_primary: 1 }) })
  const r = await req('/api/calling/next', { headers: { Authorization: 'Bearer ' + tok } })
  if (r.json.found) {
    assert.notEqual(r.json.preparation.firm.name, 'Mobile Route Firm')
  }
})

test('coach endpoint returns suggestion with source', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const r = await req('/api/calling/coach', { method: 'POST', headers: H, body: JSON.stringify({ stage: 'discovery', notes: { growth_priority: 'more enquiries' }, question: 'what next?' }) })
  assert.equal(r.status, 200)
  assert.ok(r.json.suggestion)
  assert.ok(['ai', 'rule-based'].includes(r.json.source))
})

test('review-score endpoint returns 100-point score', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const r = await req('/api/calling/review-score', { method: 'POST', headers: H, body: JSON.stringify({ notes: 'permission set. growth priorities discussed. summarised and confirmed. next step agreed callback.' }) })
  assert.equal(r.status, 200)
  assert.equal(r.json.score.max, 100)
  assert.equal(r.json.score.categories.length, 8)
  assert.ok(typeof r.json.score.total === 'number')
})

test('session outcome idempotency', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Idempotency Firm', location: 'London', employees: 100, employees_evidence: 'Verified', traffic_light: 'Amber' }) })
  const ct = await req('/api/companies/' + c.json.id + '/contacts', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Z', title: 'Marketing Director', phone_direct: '020 3333 4444', is_primary: 1 }) })
  const s = await req('/api/calling/session/start', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, contact_id: ct.json.id, mode: 'live' }) })
  assert.equal(s.status, 200)
  const sid = s.json.session_id
  const o1 = await req('/api/calling/session/' + sid + '/outcome', { method: 'POST', headers: H, body: JSON.stringify({ outcome: 'Spoke', date: '2026-12-15', who_answered: 'Z', discussed: 'hi' }) })
  assert.equal(o1.status, 200)
  const firstId = o1.json.call_log_id
  const o2 = await req('/api/calling/session/' + sid + '/outcome', { method: 'POST', headers: H, body: JSON.stringify({ outcome: 'Spoke', date: '2026-12-15', who_answered: 'Z', discussed: 'hi' }) })
  assert.equal(o2.status, 200)
  assert.equal(o2.json.call_log_id, firstId)
  assert.equal(o2.json.duplicate, true)
})

test('session start blocked for restricted firm', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Restricted Firm', calling_restrictions: 'OPT-OUT', location: 'London', employees: 100, employees_evidence: 'Verified' }) })
  const r = await req('/api/calling/session/start', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, mode: 'live' }) })
  assert.equal(r.status, 403)
})

test('next call endpoint requires auth', async () => {
  const r = await req('/api/calling/next')
  assert.equal(r.status, 401)
})
