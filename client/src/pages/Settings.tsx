import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, upload } from '../lib/api'

export default function Settings() {
  const qc = useQueryClient()
  const { data: docs } = useQuery({ queryKey: ['knowledge'], queryFn: () => api('/api/knowledge') })
  const { data: aiCfg, refetch: refetchCfg } = useQuery({ queryKey: ['ai-config'], queryFn: () => api('/api/ai/config') })
  const { data: aiUsage } = useQuery({ queryKey: ['ai-usage'], queryFn: () => api('/api/ai/usage') })
  const { data: sheetsStatus } = useQuery({ queryKey: ['sheets-status'], queryFn: () => api('/api/sheets/status') })
  const { data: sheetsMonitoring } = useQuery({ queryKey: ['sheets-monitoring'], queryFn: () => api('/api/sheets/monitoring') })
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [aiMsg, setAiMsg] = useState('')
  const [mode, setMode] = useState('')
  const [provider, setProvider] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [ollamaUrl, setOllamaUrl] = useState('')
  const [ollamaModel, setOllamaModel] = useState('')
  const [ollamaToken, setOllamaToken] = useState('')
  const [ollamaType, setOllamaType] = useState('')
  const [dailyLimit, setDailyLimit] = useState('')
  const [verifyMsg, setVerifyMsg] = useState('')
  const uploadMut = useMutation({ mutationFn: (f: File) => upload('/api/knowledge/upload', f), onSuccess: () => qc.invalidateQueries({ queryKey: ['knowledge'] }) })
  const changePw = async () => {
    try { await api('/api/change-password', { method: 'POST', body: JSON.stringify({ password: pw }) }); setMsg('Password changed'); setPw('') }
    catch (e: any) { setMsg(e.message) }
  }
  const saveAi = async () => {
    try {
      const body: any = {}
      if (mode) body.mode = mode
      if (provider) body.provider = provider
      if (model) body.model = model
      if (apiKey) body.api_key = apiKey
      if (ollamaUrl) body.ollama_url = ollamaUrl
      if (ollamaModel) body.ollama_model = ollamaModel
      if (ollamaToken) body.ollama_token = ollamaToken
      if (ollamaType) body.ollama_type = ollamaType
      if (dailyLimit) body.dailyLimit = Number(dailyLimit)
      await api('/api/ai/config', { method: 'POST', body: JSON.stringify(body) })
      setAiMsg('AI settings saved')
      setApiKey('')
      refetchCfg()
    } catch (e: any) { setAiMsg(e.message) }
  }
  const testConn = async () => {
    try {
      const r = await api('/api/ai/test', { method: 'POST', body: JSON.stringify({ provider: provider || aiCfg?.provider }) })
      setAiMsg(r.ok ? 'Connection successful' : `Failed: ${r.error}`)
    } catch (e: any) { setAiMsg(e.message) }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Change password</h2>
        <input type="password" className="border rounded px-2 py-1" value={pw} onChange={e=>setPw(e.target.value)} placeholder="New password" />
        <button onClick={changePw} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Update</button>
        {msg && <div className="text-sm">{msg}</div>}
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-3">
        <h2 className="font-semibold">AI configuration</h2>
        <p className="text-xs text-slate-500">Mode: {aiCfg?.mode} · Provider: {aiCfg?.provider || 'none'} · Model: {aiCfg?.model || 'default'} · Key: {aiCfg?.hasKey ? 'set' : 'not set'} · Ollama type: {aiCfg?.ollamaType || 'local'} · Ollama URL: {aiCfg?.ollamaUrl}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <select className="border rounded px-2 py-1" value={mode || aiCfg?.mode || ''} onChange={e=>setMode(e.target.value)}>
            <option value="">Mode (keep)</option>
            <option value="auto">Auto (online then local)</option>
            <option value="online">Online only</option>
            <option value="local">Local (Ollama) only</option>
          </select>
          <select className="border rounded px-2 py-1" value={provider || aiCfg?.provider || ''} onChange={e=>setProvider(e.target.value)}>
            <option value="">Provider (keep)</option>
            {(aiCfg?.providers||[]).map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input className="border rounded px-2 py-1" placeholder={`Model (default ${aiCfg?.providers?.find((p:any)=>p.id===(provider||aiCfg?.provider))?.defaultModel||''})`} value={model} onChange={e=>setModel(e.target.value)} />
          <input type="password" className="border rounded px-2 py-1" placeholder="API key (leave blank to keep)" value={apiKey} onChange={e=>setApiKey(e.target.value)} />
          <input className="border rounded px-2 py-1" placeholder="Ollama URL" value={ollamaUrl || aiCfg?.ollamaUrl} onChange={e=>setOllamaUrl(e.target.value)} />
          <input className="border rounded px-2 py-1" placeholder="Ollama model" value={ollamaModel || aiCfg?.ollamaModel} onChange={e=>setOllamaModel(e.target.value)} />
          <input type="password" className="border rounded px-2 py-1" placeholder="Ollama tunnel token (optional)" value={ollamaToken} onChange={e=>setOllamaToken(e.target.value)} />
          <select className="border rounded px-2 py-1" value={ollamaType || aiCfg?.ollamaType || 'local'} onChange={e=>setOllamaType(e.target.value)}>
            <option value="local">Ollama type: local (this computer)</option>
            <option value="cloud">Ollama type: cloud (ollama.com)</option>
            <option value="windows">Ollama type: Windows PC (tunnel)</option>
            <option value="free">Ollama type: free tier</option>
            <option value="rulebased">Ollama type: rule-based fallback only</option>
          </select>
          <input className="border rounded px-2 py-1" placeholder="Daily request limit" value={dailyLimit || aiCfg?.dailyLimit} onChange={e=>setDailyLimit(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <button onClick={saveAi} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Save AI settings</button>
          <button onClick={testConn} className="bg-slate-200 px-3 py-1 rounded text-sm">Test connection</button>
          <button onClick={async () => { try { const r = await api('/api/ai/verify', { method: 'POST', body: JSON.stringify({}) }); setVerifyMsg(r.genuine ? `Genuine AI verified: ${r.provider} / ${r.model}` : `Not verified: ${r.error || r.note}`) } catch (e:any) { setVerifyMsg(e.message) } }} className="bg-slate-200 px-3 py-1 rounded text-sm">Verify genuine AI</button>
        </div>
        {aiMsg && <div className="text-sm">{aiMsg}</div>}
        {verifyMsg && <div className="text-sm">{verifyMsg}</div>}
        <div className="text-xs text-slate-500">Today's AI requests: {aiUsage?.today||0} / {aiUsage?.dailyLimit||0}</div>
        <div className="text-xs text-slate-400">Privacy note: free tiers may use your prompts to improve their products. Do not send sensitive prospect data without checking the provider's terms.</div>
        <div className="text-xs text-slate-500 mt-2">
          <b>Free-tier limits:</b> {(aiCfg?.providers||[]).find((p:any)=>p.id===(provider||aiCfg?.provider))?.freeLimits || 'Select a provider to see limits.'}
        </div>
        <div className="text-xs text-slate-500 mt-2 border-t pt-2">
          <b>Local Ollama over the internet:</b> The online app cannot reach your computer directly. Run a secure tunnel (for example <code>cloudflared tunnel</code> or <code>ngrok http 11434</code>) and paste the public HTTPS URL into "Ollama URL". Add a tunnel token above if the tunnel requires authentication. Never expose Ollama without a token on a public URL.
        </div>
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-3">
        <h2 className="font-semibold">Google Sheets CRM connection</h2>
        <p className="text-xs text-slate-500">Status: {sheetsStatus?.configured ? 'Connected (service account)' : 'Not configured via service account — Freebuff connected Google Sheets available'}</p>
        <p className="text-xs text-emerald-600 mt-1">Freebuff integration: Google Sheets CRM is connected through Freebuff (account: googlesheets_hewn-groose). No separate API key needed for read access. Use Freebuff tools to read and verify CRM data.</p>
        <p className="text-xs text-slate-500">Spreadsheet: {sheetsStatus?.spreadsheetId} · Tab: {sheetsStatus?.sheet}</p>
        <p className="text-xs text-slate-400">To connect: create a Google Cloud service account, download the JSON key, save it as <code>data/sheets-service-account.json</code> on the server (or set <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>). Share the spreadsheet with the service account email. Then use "Preview sync" to check data before importing.</p>
        <div className="flex gap-2 flex-wrap">
          <button onClick={async () => {
            try {
              const r = await api('/api/sheets/validate-headers')
              alert(r.allMatch ? `All ${r.totalHeaders} headers match.` : `Mismatches: ${JSON.stringify(r.mismatches)}\nMissing: ${JSON.stringify(r.missing)}\nExtra: ${JSON.stringify(r.extra)}`)
            } catch (e:any) { alert(e.message) }
          }} className="bg-slate-200 px-3 py-1 rounded text-sm">Validate headers</button>
          <button onClick={async () => {
            try {
              const r = await api('/api/sheets/preview-import')
              alert(`Preview: ${r.totalSpreadsheetRecords} records. New firms: ${r.summary.newFirms}, Existing: ${r.summary.existingFirms}, New contacts: ${r.summary.newContacts}, Ambiguous: ${r.summary.ambiguous}, Skipped: ${r.summary.skipped}`)
            } catch (e:any) { alert(e.message) }
          }} className="bg-slate-200 px-3 py-1 rounded text-sm">Preview import (detailed)</button>
          <button onClick={async () => {
            if (!confirm('Import Google Sheets data into the app CRM? A backup will be created first. Existing records are updated, not replaced.')) return
            try {
              const r = await api('/api/sheets/execute-import', { method: 'POST', body: JSON.stringify({ approved: true, startRow: 11, endRow: 5000 }) })
              alert(`Import complete. Inserted: ${r.inserted}, Updated: ${r.updated}, Skipped: ${r.skipped}, Failed: ${r.failed}. Backup: ${r.backupPath}`)
            } catch (e:any) { alert(e.message) }
          }} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Import from Sheets (with backup)</button>
        </div>
        {sheetsMonitoring && (
          <div className="text-xs text-slate-500 mt-2 border-t pt-2 space-y-1">
            <div><b>Monitoring:</b></div>
            <div>Configured: {sheetsMonitoring.configured ? 'Yes' : 'No'}</div>
            <div>Last successful read: {sheetsMonitoring.lastSuccessfulRead || 'Never'}</div>
            <div>Last successful write-back: {sheetsMonitoring.lastSuccessfulWriteBack || 'Never'}</div>
            <div>Last error: {sheetsMonitoring.lastError || 'None'}</div>
            <div>Total records read: {sheetsMonitoring.totalRecordsRead}</div>
            <div>Total records updated: {sheetsMonitoring.totalRecordsUpdated}</div>
            <div>Failed records: {sheetsMonitoring.failedRecords}</div>
            <div>Pending approvals: {sheetsMonitoring.pendingApprovals}</div>
          </div>
        )}
        <p className="text-xs text-amber-600 mt-2">Write-back to Google Sheets requires preview and approval. Use /api/sheets/preview-writeback and /api/sheets/writeback.</p>
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Knowledge base</h2>
        <label className="text-sm bg-brand-600 text-white px-3 py-1 rounded cursor-pointer inline-block">
          Upload document
          <input type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) uploadMut.mutate(f) }} />
        </label>
        <div className="mt-2 space-y-1">
          {(docs||[]).map((d:any)=>(
            <div key={d.id} className="text-sm flex justify-between border-b py-1">
              <span>{d.filename} ({d.chars} chars)</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
