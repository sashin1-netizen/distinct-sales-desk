import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function Integrations() {
  const qc = useQueryClient()
  const { data: integrations } = useQuery({ queryKey: ['integrations'], queryFn: () => api('/api/integrations') })
  const testMut = useMutation({ mutationFn: (id: string) => api(`/api/integrations/${id}/test`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['integrations'] }) })
  const disconnectMut = useMutation({ mutationFn: (id: string) => api(`/api/integrations/${id}/disconnect`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['integrations'] }) })

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Integrations</h1>
      <p className="text-sm text-slate-500">Connect external tools to Distinct Sales Desk. Credentials are stored server-side. No secrets are exposed to the browser.</p>
      <div className="grid gap-3">
        {(integrations || []).map((i: any) => (
          <div key={i.id} className="bg-white rounded-lg shadow p-4 space-y-2">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-semibold">{i.name}</h2>
                <p className="text-xs text-slate-500">{i.description}</p>
              </div>
              <span className={`text-xs px-2 py-1 rounded ${i.status === 'connected' ? 'bg-green-100 text-green-700' : i.status === 'configured' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
                {i.status.replace('_', ' ')}
              </span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => testMut.mutate(i.id)} className="bg-slate-200 px-3 py-1 rounded text-sm">Test connection</button>
              {i.status !== 'not_configured' && (
                <button onClick={() => disconnectMut.mutate(i.id)} className="bg-red-100 text-red-700 px-3 py-1 rounded text-sm">Disconnect</button>
              )}
            </div>
            {i.last_error && <div className="text-xs text-red-600">{i.last_error}</div>}
            {i.last_sync && <div className="text-xs text-slate-400">Last sync: {i.last_sync}</div>}
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Google Sheets CRM sync</h2>
        <p className="text-xs text-slate-500">Use Settings to configure the Google Sheets service account and run sync operations.</p>
        <p className="text-xs text-slate-400">Sync log, conflicts and errors are tracked server-side. View them via the API at /api/sheets/sync-log, /api/sheets/conflicts, /api/sheets/errors.</p>
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-2">
        <h2 className="font-semibold">Research links</h2>
        <p className="text-xs text-slate-500">Generate research links for a firm. Enter the firm name and website below.</p>
        <ResearchLinks />
      </div>
    </div>
  )
}

function ResearchLinks() {
  const [firm, setFirm] = useState('')
  const [website, setWebsite] = useState('')
  const [links, setLinks] = useState<any>(null)
  const gen = async () => {
    const r = await api('/api/integrations/research-links', { method: 'POST', body: JSON.stringify({ firmName: firm, website }) })
    setLinks(r)
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input className="border rounded px-2 py-1 flex-1" placeholder="Firm name" value={firm} onChange={e => setFirm(e.target.value)} />
        <input className="border rounded px-2 py-1 flex-1" placeholder="Website (optional)" value={website} onChange={e => setWebsite(e.target.value)} />
        <button onClick={gen} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Generate links</button>
      </div>
      {links && (
        <div className="space-y-1 text-sm">
          {Object.entries(links).map(([k, v]) => v ? (
            <div key={k}><a href={v as string} target="_blank" rel="noopener noreferrer" className="text-brand-600 underline">{k}: {v as string}</a></div>
          ) : null)}
        </div>
      )}
    </div>
  )
}
