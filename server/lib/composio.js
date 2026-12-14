// Composio integration — uses REST API directly (no SDK dependency)
// Composio provides unified access to 1,500+ apps (Google Sheets, Outlook, Calendly, etc.)
// Requires COMPOSIO_API_KEY environment variable

const BASE_URL = 'https://backend.composio.dev/api/v3.1'

function getApiKey() {
  return process.env.COMPOSIO_API_KEY || null
}

export function isConfigured() {
  return !!getApiKey()
}

export function getApiKeyInfo() {
  return { configured: isConfigured(), baseUrl: BASE_URL }
}

// Create a session for a user
export async function createSession(userId = 'default') {
  const apiKey = getApiKey()
  if (!apiKey) throw new Error('COMPOSIO_API_KEY not configured')

  const res = await fetch(`${BASE_URL}/tool_router/session`, {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId }),
  })
  if (!res.ok) throw new Error(`Composio session create failed: ${res.status} ${await res.text()}`)
  return res.json()
}

// Execute a tool in a session
export async function executeTool(sessionId, toolSlug, args = {}) {
  const apiKey = getApiKey()
  if (!apiKey) throw new Error('COMPOSIO_API_KEY not configured')

  const res = await fetch(`${BASE_URL}/tool_router/session/${sessionId}/execute`, {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool_slug: toolSlug, arguments: args }),
  })
  if (!res.ok) throw new Error(`Composio execute failed: ${res.status} ${await res.text()}`)
  return res.json()
}

// Execute a meta tool
export async function executeMeta(sessionId, slug, args = {}) {
  const apiKey = getApiKey()
  if (!apiKey) throw new Error('COMPOSIO_API_KEY not configured')

  const res = await fetch(`${BASE_URL}/tool_router/session/${sessionId}/execute_meta`, {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, arguments: args }),
  })
  if (!res.ok) throw new Error(`Composio execute_meta failed: ${res.status} ${await res.text()}`)
  return res.json()
}

// List connected accounts
export async function listConnectedAccounts() {
  const apiKey = getApiKey()
  if (!apiKey) throw new Error('COMPOSIO_API_KEY not configured')

  const res = await fetch(`${BASE_URL}/connected_accounts`, {
    headers: { 'x-api-key': apiKey },
  })
  if (!res.ok) throw new Error(`Composio list accounts failed: ${res.status} ${await res.text()}`)
  return res.json()
}

// List available toolkits
export async function listToolkits() {
  const apiKey = getApiKey()
  if (!apiKey) throw new Error('COMPOSIO_API_KEY not configured')

  const res = await fetch(`${BASE_URL}/toolkits`, {
    headers: { 'x-api-key': apiKey },
  })
  if (!res.ok) throw new Error(`Composio list toolkits failed: ${res.status} ${await res.text()}`)
  return res.json()
}

// Search for tools
export async function searchTools(sessionId, queries) {
  const result = await executeMeta(sessionId, 'COMPOSIO_SEARCH_TOOLS', { queries })
  return result
}

// Get spreadsheet info via Composio
export async function getSpreadsheetInfo(sessionId, spreadsheetId) {
  return executeTool(sessionId, 'GOOGLESHEETS_GET_SPREADSHEET_INFO', { spreadsheet_id: spreadsheetId })
}

// Read sheet values via Composio
export async function getSheetValues(sessionId, spreadsheetId, range) {
  return executeTool(sessionId, 'GOOGLESHEETS_VALUES_GET', { spreadsheet_id: spreadsheetId, range })
}

// Write cell via Composio
export async function updateSheetValues(sessionId, spreadsheetId, range, values) {
  return executeTool(sessionId, 'GOOGLESHEETS_VALUES_UPDATE', { spreadsheet_id: spreadsheetId, range, values })
}

// Connect an app (get OAuth URL)
export async function connectApp(sessionId, toolkit) {
  return executeMeta(sessionId, 'COMPOSIO_MANAGE_CONNECTIONS', { action: 'initiate', toolkit })
}

export default {
  isConfigured,
  getApiKeyInfo,
  createSession,
  executeTool,
  executeMeta,
  listConnectedAccounts,
  listToolkits,
  searchTools,
  getSpreadsheetInfo,
  getSheetValues,
  updateSheetValues,
  connectApp,
}
