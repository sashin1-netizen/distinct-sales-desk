import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'desk-'))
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

test('login with default creds', async () => {
  const r = await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sashin', password: 'changeme' }) })
  assert.equal(r.status, 200)
  assert.ok(r.json.token)
})

test('stats endpoint', async () => {
  const tok = (await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sashin', password: 'changeme' }) })).json.token
  const r = await req('/api/stats', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.equal(typeof r.json.total, 'number')
})

test('import csv', async () => {
  const tok = (await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sashin', password: 'changeme' }) })).json.token
  const csv = 'name,location,country,employees\nTest Firm Ltd,London,United Kingdom,100\n'
  const fd = new FormData()
  fd.append('file', new Blob([csv]), 't.csv')
  const r = await fetch(base + '/api/import/csv', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: fd })
  const j = await r.json()
  assert.equal(j.imported, 1)
})

test('next best call', async () => {
  const tok = (await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sashin', password: 'changeme' }) })).json.token
  const r = await req('/api/next-best-call', { headers: { Authorization: 'Bearer ' + tok } })
  assert.equal(r.status, 200)
  assert.ok(r.json.top || r.json.top5)
})

test('coach', async () => {
  const tok = (await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sashin', password: 'changeme' }) })).json.token
  const r = await req('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ prospect_text: 'We already have an agency and no budget' }) })
  assert.equal(r.status, 200)
  assert.ok(r.json.suggested_response)
})
