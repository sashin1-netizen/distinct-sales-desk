import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'desk-research-'))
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

test('research dashboard returns counts', async () => {
  const tok = await login()
  const r = await req('/api/research/dashboard', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(typeof r.json.total_firms === 'number')
  assert.ok(r.json.by_status)
})

test('research list returns firms', async () => {
  const tok = await login()
  const r = await req('/api/research', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
})

test('saving verified research qualifies firm', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Research Test Firm', location: 'London', traffic_light: 'Amber' }) })
  await req('/api/companies/' + c.json.id + '/contacts', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Contact X', title: 'Marketing Director', phone_direct: '020 5555 6666', is_primary: 1 }) })
  const r = await req('/api/research/' + c.json.id, { method: 'POST', headers: H, body: JSON.stringify({
    employee_headcount: 120,
    headcount_source: 'Official website',
    verification_date: '2026-12-14',
    confidence: 'Verified',
    evidence_status: 'Qualified',
    research_status: 'Qualified',
    best_contact_name: 'Contact X',
    contact_title: 'Marketing Director',
    role_verification_source: 'LinkedIn',
    role_verification_date: '2026-12-14',
    phone_number: '020 5555 6666',
    route_type: 'personal DDI',
    route_verification_source: 'Company website',
    route_verification_date: '2026-12-14',
    route_eligible: 1,
  }) })
  assert.equal(r.status, 200)
  assert.equal(r.json.research.research_status, 'Qualified')
  // clearance should now pass (headcount verified)
  assert.equal(r.json.clearance.eligible, true)
})

test('research requires auth', async () => {
  const r = await req('/api/research/dashboard')
  assert.equal(r.status, 401)
})
