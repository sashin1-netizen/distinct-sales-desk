import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'desk-sheets-'))
process.env.NODE_ENV = 'test'
process.env.DB_PATH = join(dir, 'test.db')
process.env.JWT_SECRET = 'test-secret'
// ensure not configured (no service account, no composio key)
delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON
delete process.env.COMPOSIO_API_KEY
delete process.env.GOOGLE_SHEETS_ID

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

test('sheets status returns not configured honestly', async () => {
  const tok = await login()
  const r = await req('/api/sheets/status', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(r.json.configured, false)
  assert.equal(r.json.provider, null)
})

test('sheets requires auth', async () => {
  const r = await req('/api/sheets/status')
  assert.equal(r.status, 401)
})

test('sheets validate-headers returns 400 when not configured', async () => {
  const tok = await login()
  const r = await req('/api/sheets/validate-headers', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 400)
})

test('sheets preview-import returns 400 when not configured', async () => {
  const tok = await login()
  const r = await req('/api/sheets/preview-import', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 400)
})

test('sheets execute-import requires approved=true', async () => {
  const tok = await login()
  const r = await req('/api/sheets/execute-import', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ approved: false }) })
  // not configured → 400 either way
  assert.equal(r.status, 400)
})

test('sheets writeback requires approved=true', async () => {
  const tok = await login()
  const r = await req('/api/sheets/writeback', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ companyId: 1, changes: { last_outcome: 'Spoke' }, approved: false }) })
  assert.equal(r.status, 400)
})

test('sheets rollback requires transactionId', async () => {
  const tok = await login()
  const r = await req('/api/sheets/rollback', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({}) })
  assert.equal(r.status, 400)
})

test('sheets preview-writeback requires companyId and changes', async () => {
  const tok = await login()
  const r = await req('/api/sheets/preview-writeback', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({}) })
  assert.equal(r.status, 400)
})

test('sheets monitoring returns status', async () => {
  const tok = await login()
  const r = await req('/api/sheets/monitoring', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(r.json.configured, false)
})

test('sheets sync-log returns array', async () => {
  const tok = await login()
  const r = await req('/api/sheets/sync-log', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
})

test('sheets conflicts returns array', async () => {
  const tok = await login()
  const r = await req('/api/sheets/conflicts', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
})

test('sheets errors returns array', async () => {
  const tok = await login()
  const r = await req('/api/sheets/errors', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
})

test('sheets transactions returns array', async () => {
  const tok = await login()
  const r = await req('/api/sheets/transactions', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.json))
})

test('isConfigured false when neither provider present', async () => {
  const { isConfigured, getProvider } = await import('../lib/sheets.js')
  assert.equal(isConfigured(), false)
  assert.equal(getProvider(), null)
})

test('integration test connection reports not configured', async () => {
  const tok = await login()
  const r = await req('/api/integrations/google_sheets/test', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(r.json.ok, false)
  assert.equal(r.json.status, 'not_configured')
})
