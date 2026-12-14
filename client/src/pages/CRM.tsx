import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, upload } from '../lib/api'
import { Link } from 'react-router-dom'

export default function CRM() {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [light, setLight] = useState('')
  const { data } = useQuery({ queryKey: ['companies', q, light], queryFn: () => api(`/api/companies?q=${encodeURIComponent(q)}&light=${light}&limit=500`) })
  const rows = data?.rows || []
  const importMut = useMutation({
    mutationFn: (file: File) => upload('/api/import/csv', file),
    onSuccess: (r) => { alert(`Imported ${r.imported}, duplicates ${r.duplicates}, skipped ${r.skipped}`); qc.invalidateQueries({ queryKey: ['companies'] }) },
  })
  const exportCsv = () => { window.open('/api/export/csv', '_blank') }
  const template = () => { window.open('/api/export/template', '_blank') }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">CRM</h1>
        <div className="flex gap-2">
          <button onClick={template} className="text-sm bg-slate-200 px-3 py-1 rounded">Template</button>
          <button onClick={exportCsv} className="text-sm bg-slate-200 px-3 py-1 rounded">Export CSV</button>
          <label className="text-sm bg-brand-600 text-white px-3 py-1 rounded cursor-pointer">
            Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importMut.mutate(f) }} />
          </label>
        </div>
      </div>
      <div className="flex gap-2">
        <input className="border rounded px-3 py-2 flex-1" placeholder="Search name, location, practice areas..." value={q} onChange={e=>setQ(e.target.value)} />
        <select className="border rounded px-3 py-2" value={light} onChange={e=>setLight(e.target.value)}>
          <option value="">All lights</option>
          <option value="Green">Green</option>
          <option value="Amber">Amber</option>
          <option value="Red">Red</option>
        </select>
      </div>
      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-100">
            <tr>
              <th className="text-left p-2">Firm</th>
              <th className="text-left p-2">Location</th>
              <th className="text-left p-2">Employees</th>
              <th className="text-left p-2">Light</th>
              <th className="text-left p-2">Next action</th>
              <th className="text-left p-2">Follow-up</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c: any) => (
              <tr key={c.id} className="border-t hover:bg-slate-50">
                <td className="p-2"><Link to={`/crm/${c.id}`} className="text-brand-600 hover:underline">{c.name}</Link></td>
                <td className="p-2">{c.location || '—'}</td>
                <td className="p-2">{c.employees ?? '—'}</td>
                <td className="p-2"><span className={`px-2 py-0.5 rounded text-xs ${c.traffic_light==='Green'?'bg-green-100 text-green-700':c.traffic_light==='Red'?'bg-red-100 text-red-700':'bg-amber-100 text-amber-700'}`}>{c.traffic_light}</span></td>
                <td className="p-2 max-w-xs truncate">{c.next_action || '—'}</td>
                <td className="p-2">{c.follow_up_date || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="p-4 text-slate-500 text-sm">No prospects. Import a CSV to begin.</div>}
      </div>
    </div>
  )
}
