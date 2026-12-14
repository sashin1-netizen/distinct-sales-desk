import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function CrmIntegration() {
  const qc = useQueryClient()
  const { data: sheetsStatus } = useQuery({ queryKey: ['sheets-status'], queryFn: () => api('/api/sheets/status') })
  const { data: monitoring } = useQuery({ queryKey: ['sheets-monitoring'], queryFn: () => api('/api/sheets/monitoring') })
  const { data: syncLog } = useQuery({ queryKey: ['sync-log'], queryFn: () => api('/api/sheets/sync-log?limit=20') })
  const { data: conflicts } = useQuery({ queryKey: ['sync-conflicts'], queryFn: () => api('/api/sheets/conflicts') })
  const { data: errors } = useQuery({ queryKey: ['sync-errors'], queryFn: () => api('/api/sheets/errors') })

  const [testResult, setTestResult] = useState<any>(null)
  const [headerResult, setHeaderResult] = useState<any>(null)
  const [previewImportResult, setPreviewImportResult] = useState<any>(null)
  const [writebackPreview, setWritebackPreview] = useState<any>(null)
  const [writebackResult, setWritebackResult] = useState<any>(null)
  const [companyId, setCompanyId] = useState('')
  const [changesJson, setChangesJson] = useState('{"last_outcome":"Spoke","touch_count":1}')
  const [msg, setMsg] = useState('')

  const testConn = async () => {
    try {
      const r = await api('/api/integrations/google_sheets/test', { method: 'POST' })
      setTestResult(r)
      qc.invalidateQueries({ queryKey: ['sheets-status'] })
    } catch (e: any) { setMsg(e.message) }
  }
  const validateHeaders = async () => {
    try { setHeaderResult(await api('/api/sheets/validate-headers')) }
    catch (e: any) { setMsg(e.message) }
  }
  const previewImport = async () => {
    try { setPreviewImportResult(await api('/api/sheets/preview-import')) }
    catch (e: any) { setMsg(e.message) }
  }
  const previewWriteback = async () => {
    try {
      const changes = JSON.parse(changesJson)
      const r = await api('/api/sheets/preview-writeback', { method: 'POST', body: JSON.stringify({ companyId: Number(companyId), changes }) })
      setWritebackPreview(r)
    } catch (e: any) { setMsg(e.message) }
  }
  const executeWriteback = async () => {
    if (!confirm('Execute live write-back to Google Sheets? Only approved changes will be written.')) return
    try {
      const changes = JSON.parse(changesJson)
      const r = await api('/api/sheets/writeback', { method: 'POST', body: JSON.stringify({ companyId: Number(companyId), changes, approved: true }) })
      setWritebackResult(r)
      qc.invalidateQueries({ queryKey: ['sync-log'] })
    } catch (e: any) { setMsg(e.message) }
  }

  const configured = sheetsStatus?.configured

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">CRM Integration</h1>
      <p className="text-sm text-slate-500">Secure Google Sheets CRM synchronisation. Credentials are stored server-side. The app is ready once a service account or Composio key is supplied.</p>

      {msg && <div className="bg-red-50 border border-red-200 text-red-700 rounded p-3 text-sm">{msg}</div>}

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Connection status</h2>
        <div className="text-sm space-y-1">
          <div>Provider: {configured ? 'Google service account' : (monitoring?.configured ? 'Configured' : 'Not configured')}</div>
          <div>Status: {configured ? 'Connected' : 'Awaiting credentials'}</div>
          <div>Spreadsheet: {sheetsStatus?.spreadsheetId}</div>
          <div>Tab: {sheetsStatus?.sheet}</div>
          <div>Freebuff connected: {sheetsStatus?.freebuffConnected ? 'Yes' : 'No'}</div>
          {monitoring && (
            <>
              <div>Last successful read: {monitoring.lastSuccessfulRead || 'Never'}</div>
              <div>Last successful write-back: {monitoring.lastSuccessfulWriteBack || 'Never'}</div>
              <div>Last error: {monitoring.lastError || 'None'}</div>
              <div>Total records read: {monitoring.totalRecordsRead}</div>
              <div>Total records updated: {monitoring.totalRecordsUpdated}</div>
              <div>Failed records: {monitoring.failedRecords}</div>
              <div>Pending approvals: {monitoring.pendingApprovals}</div>
            </>
          )}
        </div>
        <div className="flex gap-2 flex-wrap mt-2">
          <button onClick={testConn} className="bg-slate-200 px-3 py-1 rounded text-sm">Test connection</button>
          <button onClick={validateHeaders} className="bg-slate-200 px-3 py-1 rounded text-sm">Test read (validate headers)</button>
        </div>
        {testResult && <pre className="text-xs bg-slate-50 p-2 rounded mt-2 overflow-x-auto">{JSON.stringify(testResult, null, 2)}</pre>}
        {headerResult && <pre className="text-xs bg-slate-50 p-2 rounded mt-2 overflow-x-auto">{JSON.stringify(headerResult, null, 2)}</pre>}
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Stage 1 — Read-only test</h2>
        <p className="text-xs text-slate-500">Read the spreadsheet, validate column mappings, compare with SQLite. No writes.</p>
        <button onClick={previewImport} className="bg-slate-200 px-3 py-1 rounded text-sm">Preview import (read-only)</button>
        {previewImportResult && (
          <pre className="text-xs bg-slate-50 p-2 rounded mt-2 overflow-x-auto max-h-64">{JSON.stringify(previewImportResult.summary, null, 2)}</pre>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Stage 2 — Dry-run write-back</h2>
        <p className="text-xs text-slate-500">Identify records that would change. Show conflicts. No external writes.</p>
        <div className="flex gap-2 flex-wrap">
          <input className="border rounded px-2 py-1 text-sm" placeholder="Company ID" value={companyId} onChange={e => setCompanyId(e.target.value)} />
          <input className="border rounded px-2 py-1 text-sm flex-1" placeholder='Changes JSON' value={changesJson} onChange={e => setChangesJson(e.target.value)} />
          <button onClick={previewWriteback} className="bg-slate-200 px-3 py-1 rounded text-sm">Preview write-back</button>
        </div>
        {writebackPreview && (
          <pre className="text-xs bg-slate-50 p-2 rounded mt-2 overflow-x-auto max-h-64">{JSON.stringify(writebackPreview, null, 2)}</pre>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Stage 3 — Controlled live write-back</h2>
        <p className="text-xs text-slate-500">Write only approved fields. Log every change. Verify written values. Requires approved=true.</p>
        <button onClick={executeWriteback} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Execute write-back (approved)</button>
        {writebackResult && (
          <pre className="text-xs bg-slate-50 p-2 rounded mt-2 overflow-x-auto max-h-64">{JSON.stringify(writebackResult, null, 2)}</pre>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Sync history</h2>
        <pre className="text-xs bg-slate-50 p-2 rounded overflow-x-auto max-h-48">{JSON.stringify(syncLog, null, 2)}</pre>
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Conflicts</h2>
        <pre className="text-xs bg-slate-50 p-2 rounded overflow-x-auto max-h-48">{JSON.stringify(conflicts, null, 2)}</pre>
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Errors</h2>
        <pre className="text-xs bg-slate-50 p-2 rounded overflow-x-auto max-h-48">{JSON.stringify(errors, null, 2)}</pre>
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Credential setup</h2>
        <p className="text-xs text-slate-500">Option A: Service account — set GOOGLE_SERVICE_ACCOUNT_JSON env var or place data/sheets-service-account.json. Share the spreadsheet with the service account email.</p>
        <p className="text-xs text-slate-500">Option B: Composio — set COMPOSIO_API_KEY env var. Connect a Google Sheets account via Composio dashboard.</p>
        <p className="text-xs text-amber-600">Never paste credentials into the browser or chat. Secrets are stored server-side only.</p>
      </div>
    </div>
  )
}