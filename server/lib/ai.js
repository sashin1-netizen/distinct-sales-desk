import { db } from '../db.js'

let lastSuccessAt = null
let lastError = null
let lastModel = null

const REQUEST_TIMEOUT_MS = 120000

const PROVIDERS = {
  gemini: { name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.5-flash', needsKey: true, privacy: 'Free tier may use prompts to improve Google products.', freeLimits: 'No card needed. Limits shown in AI Studio. Free tier trains on your data (except EEA/UK/CH).' },
  groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1', defaultModel: 'openai/gpt-oss-120b', needsKey: true, privacy: 'No inference data retained by default.', freeLimits: '~30 requests/min, ~1,000/day, ~200,000 tokens/day per model.' },
  openrouter: { name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', defaultModel: 'openrouter/free', needsKey: true, privacy: 'Depends on upstream provider.', freeLimits: '~20 requests/min, ~50/day (1,000/day after buying 10 credits).' },
  ollama: { name: 'Ollama (local)', base: 'http://localhost:11434/v1', defaultModel: 'llama3.2', needsKey: false, privacy: 'Runs on your computer. No data leaves it.', freeLimits: 'No remote limits. Depends on your computer hardware.' },
}

export function getCfg(key, fallback = null) {
  const r = db.prepare('SELECT value FROM ai_config WHERE key=?').get(key)
  return r ? r.value : fallback
}
export function setCfg(key, value) {
  db.prepare('INSERT INTO ai_config (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value)
}
export function getConfig() {
  return {
    mode: getCfg('mode', 'auto'),
    provider: getCfg('provider', ''),
    model: getCfg('model', ''),
    hasKey: !!getCfg('api_key', ''),
    ollamaUrl: getCfg('ollama_url', 'http://localhost:11434/v1'),
    ollamaModel: getCfg('ollama_model', 'llama3.2'),
    ollamaType: getCfg('ollama_type', 'local'),
    hasOllamaToken: !!getCfg('ollama_token', ''),
    hasCfAccess: !!getCfg('cf_access_client_id', ''),
    dailyLimit: Number(getCfg('daily_limit', '50')) || 50,
    providers: Object.entries(PROVIDERS).map(([id,p]) => ({ id, name: p.name, defaultModel: p.defaultModel, needsKey: p.needsKey, privacy: p.privacy, freeLimits: p.freeLimits })),
  }
}
export function setConfig(c) {
  if (c.mode !== undefined) setCfg('mode', c.mode)
  if (c.provider !== undefined) setCfg('provider', c.provider)
  if (c.model !== undefined) setCfg('model', c.model)
  if (c.api_key !== undefined) setCfg('api_key', c.api_key)
  if (c.ollama_url !== undefined) setCfg('ollama_url', c.ollama_url)
  if (c.ollama_model !== undefined) setCfg('ollama_model', c.ollama_model)
  if (c.ollama_type !== undefined) setCfg('ollama_type', c.ollama_type)
  if (c.ollama_token !== undefined) setCfg('ollama_token', c.ollama_token)
  if (c.cf_access_client_id !== undefined) setCfg('cf_access_client_id', c.cf_access_client_id)
  if (c.cf_access_client_secret !== undefined) setCfg('cf_access_client_secret', c.cf_access_client_secret)
  if (c.dailyLimit !== undefined) setCfg('daily_limit', String(c.dailyLimit))
}

function todayCount() {
  return db.prepare("SELECT COUNT(*) c FROM ai_usage WHERE date(created_at)=date('now')").get().c
}

function resolveProvider() {
  const cfg = getConfig()
  const mode = cfg.mode || 'auto'
  // determine order
  let order = []
  if (mode === 'online') order = [cfg.provider || 'gemini']
  else if (mode === 'local') order = ['ollama']
  else if (mode === 'auto') {
    // try online first if key present, then local, then none
    if (cfg.provider && getCfg('api_key')) order.push(cfg.provider)
    order.push('ollama')
  }
  // build list with fallback
  const candidates = []
  for (const p of order) {
    if (p === 'ollama') {
      candidates.push({ id: 'ollama', base: cfg.ollamaUrl, model: cfg.ollamaModel || 'llama3.2', key: cfg.ollamaToken || '' })
    } else {
      const key = getCfg('api_key', '')
      const info = PROVIDERS[p]
      if (!info) continue
      if (info.needsKey && !key) continue
      candidates.push({ id: p, base: info.base, model: cfg.model || info.defaultModel, key })
    }
  }
  return candidates
}

export async function chat({ messages, feature, maxTokens = 600, temperature = 0.4 }) {
  // daily limit check
  const cfg = getConfig()
  if (todayCount() >= cfg.dailyLimit) {
    return { ok: false, source: 'limit', error: 'Daily AI request limit reached. Rule-based fallback used.' }
  }
  const candidates = resolveProvider()
  if (candidates.length === 0) {
    return { ok: false, source: 'none', error: 'No AI provider configured.' }
  }
  let lastErr = null
  for (const c of candidates) {
    try {
      const headers = { 'Content-Type': 'application/json' }
      if (c.key) headers['Authorization'] = 'Bearer ' + c.key
      const cfId = getCfg('cf_access_client_id', '')
      const cfSecret = getCfg('cf_access_client_secret', '')
      if (cfId) headers['CF-Access-Client-Id'] = cfId
      if (cfSecret) headers['CF-Access-Client-Secret'] = cfSecret
      const body = { model: c.model, messages, max_tokens: maxTokens, temperature }
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      let res
      try {
        res = await fetch(c.base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal })
      } finally {
        clearTimeout(timer)
      }
      if (!res.ok) {
        const txt = await res.text()
        lastErr = `${c.id}: ${res.status} ${txt.slice(0,200)}`
        continue
      }
      const data = await res.json()
      const text = data?.choices?.[0]?.message?.content || ''
      if (!text) { lastErr = `${c.id}: empty response`; continue }
      db.prepare('INSERT INTO ai_usage (provider,model,feature,tokens) VALUES (?,?,?,?)').run(c.id, c.model, feature || 'chat', data?.usage?.total_tokens || 0)
      lastSuccessAt = new Date().toISOString()
      lastModel = c.model
      lastError = null
      return { ok: true, source: 'ai', provider: c.id, model: c.model, text }
    } catch (e) {
      lastErr = `${c.id}: ${e.message}`
      lastError = lastErr
    }
  }
  lastError = lastErr || 'All providers failed.'
  return { ok: false, source: 'error', error: lastErr || 'All providers failed.' }
}

export async function testConnection(providerId) {
  const cfg = getConfig()
  let base, model, key
  if (providerId === 'ollama') {
    base = cfg.ollamaUrl; model = cfg.ollamaModel; key = cfg.ollamaToken || ''
  } else {
    const info = PROVIDERS[providerId]
    if (!info) return { ok: false, error: 'Unknown provider' }
    base = info.base; model = cfg.model || info.defaultModel; key = getCfg('api_key','')
    if (info.needsKey && !key) return { ok: false, error: 'API key required' }
  }
  try {
    const headers = { 'Content-Type': 'application/json' }
    if (key) headers['Authorization'] = 'Bearer ' + key
    const cfId = getCfg('cf_access_client_id', '')
    const cfSecret = getCfg('cf_access_client_secret', '')
    if (cfId) headers['CF-Access-Client-Id'] = cfId
    if (cfSecret) headers['CF-Access-Client-Secret'] = cfSecret
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    let res
    try { res = await fetch(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify({ model, messages: [{role:'user',content:'Reply with OK'}], max_tokens: 5 }), signal: controller.signal }) }
    finally { clearTimeout(timer) }
    const txt = await res.text()
    if (!res.ok) return { ok: false, error: `${res.status} ${txt.slice(0,200)}` }
    return { ok: true, message: 'Connection successful' }
  } catch (e) {
    return { ok: false, error: e.message }
  }
}

export async function verifyGenuine(providerId) {
  const result = await chat({ messages: [{ role: 'user', content: 'Reply with exactly the word: PONG' }], feature: 'verify', maxTokens: 10, temperature: 0 })
  if (!result.ok) return { genuine: false, source: result.source, error: result.error }
  const text = (result.text || '').trim().toUpperCase()
  const genuine = text.includes('PONG')
  return { genuine, source: result.source, provider: result.provider, model: result.model, response: result.text, note: genuine ? 'Real model responded correctly.' : 'Response did not match probe; may be fallback or unexpected.' }
}
export async function healthCheck() {
  const cfg = getConfig()
  const url = cfg.ollamaUrl || 'http://localhost:11434/v1'
  const model = cfg.ollamaModel || 'llama3.2'
  const key = cfg.ollamaToken || ''
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const headers = { 'Content-Type': 'application/json' }
    if (key) headers['Authorization'] = 'Bearer ' + key
    const res = await fetch(url.replace(/\/$/, '') + '/models', { headers, signal: controller.signal })
    if (!res.ok) return { ok: false, online: false, model, models: [], error: `HTTP ${res.status}`, lastSuccessAt, lastError }
    const data = await res.json()
    const models = (data?.data || data?.models || []).map(m => m.id || m.name || m.model).filter(Boolean)
    const modelAvailable = models.length === 0 || models.includes(model)
    return { ok: true, online: true, model, modelAvailable, models, lastSuccessAt, lastError }
  } catch (e) {
    return { ok: false, online: false, model, models: [], error: e.message, lastSuccessAt, lastError }
  } finally {
    clearTimeout(timer)
  }
}

export function getStatus() {
  return {
    lastSuccessAt,
    lastError,
    lastModel,
    timeoutMs: REQUEST_TIMEOUT_MS,
    online: !!lastSuccessAt && !lastError,
  }
}

export { PROVIDERS }
