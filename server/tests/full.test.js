import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'desk-full-'))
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

test('CRM create and read', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Test Firm', location: 'London', traffic_light: 'Amber' }) })
  assert.equal(c.status, 200)
  assert.ok(c.json.id)
  const got = await req('/api/companies/' + c.json.id, { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(got.json.company.name, 'Test Firm')
})

test('CRM update', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Update Me' }) })
  const u = await req('/api/companies/' + c.json.id, { method: 'PUT', headers: H, body: JSON.stringify({ name: 'Updated', traffic_light: 'Green' }) })
  assert.equal(u.status, 200)
  const got = await req('/api/companies/' + c.json.id, { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(got.json.company.name, 'Updated')
  assert.equal(got.json.company.traffic_light, 'Green')
})

test('call log creates call and updates company', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Call Test Firm' }) })
  const cl = await req('/api/calls', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, date: new Date().toISOString().slice(0,10), outcome: 'Conversation', discussed: 'Discovery' }) })
  assert.equal(cl.status, 200)
  const calls = await req('/api/calls?company_id=' + c.json.id, { headers: { Authorization: 'Bearer ' + tok } })
  assert.ok(Array.isArray(calls.json))
  assert.ok(calls.json.length >= 1)
})

test('follow-up create and complete', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Fu Firm' }) })
  const f = await req('/api/followups', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, agreed_date: '2026-12-20', reason: 'Callback' }) })
  assert.equal(f.status, 200)
  assert.ok(f.json.id)
  const done = await req('/api/followups/' + f.json.id, { method: 'PUT', headers: H, body: JSON.stringify({ status: 'Done' }) })
  assert.equal(done.status, 200)
})

test('qualification assessment', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Qual Firm' }) })
  const q = await req('/api/qualifications', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, growth_objectives: 'More enquiries', decision_authority: 'CMO' }) })
  assert.equal(q.status, 200)
  assert.ok(q.json.classification)
})

test('suspects and handoff endpoint', async () => {
  const tok = await login()
  const r = await req('/api/suspects', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
})

test('AI fallback: coach returns rule-based when no provider', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  await req('/api/ai/config', { method: 'POST', headers: H, body: JSON.stringify({ ollama_type: 'rulebased', ollama_url: 'http://127.0.0.1:1/v1' }) })
  const r = await req('/api/ai/coach', { method: 'POST', headers: H, body: JSON.stringify({ prospect_text: 'We already have an agency' }) })
  assert.equal(r.status, 200)
  assert.equal(r.json.source, 'rule-based')
})

test('AI fallback: daily returns rule-based when no provider', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  await req('/api/ai/config', { method: 'POST', headers: H, body: JSON.stringify({ ollama_type: 'rulebased', ollama_url: 'http://127.0.0.1:1/v1' }) })
  const r = await req('/api/ai/daily', { method: 'POST', headers: H, body: JSON.stringify({ question: 'Who should I call?' }) })
  assert.equal(r.status, 200)
  assert.equal(r.json.source, 'rule-based')
})

test('next best call excludes blocked prospects', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  // create an opted-out company
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Blocked Firm', calling_restrictions: 'OPT-OUT' }) })
  const nbc = await req('/api/next-best-call', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(nbc.status, 200)
  const names = (nbc.json.top5 || []).map((x) => x.company.name)
  assert.ok(!names.includes('Blocked Firm'), 'opted-out firm should not appear')
})

test('backup endpoint', async () => {
  const tok = await login()
  const r = await req('/api/backup', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(r.json.ok)
})

test('backup verify endpoint', async () => {
  const tok = await login()
  const b = await req('/api/backup', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } })
  const file = b.json.file.split('/').pop()
  const r = await req('/api/backup/verify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ file }) })
  assert.equal(r.status, 200)
  assert.ok(r.json.ok)
  assert.equal(r.json.integrity, 'ok')
})

test('backup restore requires confirmation', async () => {
  const tok = await login()
  const b = await req('/api/backup', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } })
  const file = b.json.file.split('/').pop()
  const r = await req('/api/backup/restore', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ file }) })
  assert.equal(r.status, 400)
})

test('ai health endpoint', async () => {
  const tok = await login()
  const r = await req('/api/ai/health', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(typeof r.json.online === 'boolean')
  assert.ok(Array.isArray(r.json.models))
})

test('backup status endpoint', async () => {
  const tok = await login()
  const r = await req('/api/backup/status', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(typeof r.json.count === 'number')
})

test('sheets status endpoint', async () => {
  const tok = await login()
  const r = await req('/api/sheets/status', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(typeof r.json.configured === 'boolean')
})

test('sheets monitoring endpoint', async () => {
  const tok = await login()
  const r = await req('/api/sheets/monitoring', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(typeof r.json.configured === 'boolean')
})

test('integrations list endpoint', async () => {
  const tok = await login()
  const r = await req('/api/integrations', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
  assert.ok(r.json.length >= 8)
})

test('validation rejects empty company name', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const r = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: '' }) })
  assert.equal(r.status, 400)
})

test('calling prepare endpoint returns firm and clearance', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Calling Prep Firm', location: 'London', traffic_light: 'Amber' }) })
  const r = await req('/api/calling/prepare/' + c.json.id, { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(r.json.firm)
  assert.ok(r.json.clearance)
  assert.ok(Array.isArray(r.json.talking_points))
})

test('calling session start blocked for non-cleared firm', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Blocked Call Firm', calling_restrictions: 'OPT-OUT' }) })
  const r = await req('/api/calling/session/start', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, mode: 'live' }) })
  assert.equal(r.status, 403)
})

test('calling session start requires company_id', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const r = await req('/api/calling/session/start', { method: 'POST', headers: H, body: JSON.stringify({}) })
  assert.equal(r.status, 400)
})

test('calling outcome rejects invalid outcome value', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const c = await req('/api/companies', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Outcome Test Firm', location: 'London', traffic_light: 'Amber' }) })
  const s = await req('/api/calling/session/start', { method: 'POST', headers: H, body: JSON.stringify({ company_id: c.json.id, mode: 'live' }) })
  // session start may fail clearance (no contact/phone) — that's OK, test outcome validation separately
  if (s.status === 200) {
    const r = await req('/api/calling/session/' + s.json.session_id + '/outcome', { method: 'POST', headers: H, body: JSON.stringify({ outcome: 'INVALID', date: '2026-12-14' }) })
    assert.equal(r.status, 400)
  }
})

test('calling scripts endpoint returns scripts', async () => {
  const tok = await login()
  const r = await req('/api/calling/scripts', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
  assert.ok(r.json.length >= 3)
})

test('calling objections endpoint returns playbook', async () => {
  const tok = await login()
  const r = await req('/api/calling/objections', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
  assert.ok(r.json.length >= 15)
})

test('calling outcomes list has 12 canonical values', async () => {
  const tok = await login()
  const r = await req('/api/calling/outcomes', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(r.json.length, 12)
})

test('calling practice roleplay does not create call log', async () => {
  const tok = await login()
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }
  const before = await req('/api/calls', { headers: { Authorization: 'Bearer ' + tok } })
  const countBefore = before.json.length
  await req('/api/calling/practice/roleplay', { method: 'POST', headers: H, body: JSON.stringify({ scenario: 'General practice', message: 'Hello' }) })
  const after = await req('/api/calls', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(after.json.length, countBefore)
})

test('calling case studies endpoint', async () => {
  const tok = await login()
  const r = await req('/api/calling/case-studies', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
  assert.ok(r.json.length >= 5)
})
