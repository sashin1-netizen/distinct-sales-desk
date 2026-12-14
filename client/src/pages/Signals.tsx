import { useParams, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function Signals() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: companies } = useQuery({ queryKey: ['companies-all4'], queryFn: () => api('/api/companies?limit=1000') })
  const { data: signals } = useQuery({ queryKey: ['signals', id], queryFn: () => api(`/api/signals/${id}`), enabled: !!id })
  const { data: quals } = useQuery({ queryKey: ['quals', id], queryFn: () => api(`/api/qualifications/${id}`), enabled: !!id })
  const [sig, setSig] = useState({ signal_type: '', description: '', evidence_url: '', observed_date: '', verified: false, hypothesis: false })
  const addSig = useMutation({ mutationFn: (b: any) => api('/api/signals', { method: 'POST', body: JSON.stringify({ ...b, company_id: Number(id) }) }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['signals', id] }); setSig({ signal_type: '', description: '', evidence_url: '', observed_date: '', verified: false, hypothesis: false }) } })
  const [q, setQ] = useState({ current_position: '', desired_position: '', growth_objectives: '', acquisition_channels: '', enquiry_volume: '', enquiry_quality: '', conversion: '', instructed_cases: '', measurement: '', agency_performance: '', budget: '', decision_authority: '', timing: '', gap_summary: '' })
  const addQual = useMutation({ mutationFn: (b: any) => api('/api/qualifications', { method: 'POST', body: JSON.stringify({ ...b, company_id: Number(id) }) }), onSuccess: () => qc.invalidateQueries({ queryKey: ['quals', id] }) })

  if (!id) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Buying signals & qualification</h1>
        <select className="border rounded px-2 py-1 w-full max-w-md" onChange={e => { if (e.target.value) nav(`/signals/${e.target.value}`) }}>
          <option value="">Choose a firm...</option>
          {(companies?.rows||[]).map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Buying signals & qualification</h1>
        <button onClick={() => nav('/signals')} className="text-sm bg-slate-200 px-3 py-1 rounded">Change firm</button>
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-3">
        <h2 className="font-semibold">Add buying signal</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <input className="border rounded px-2 py-1" placeholder="Signal type (e.g. New website)" value={sig.signal_type} onChange={e=>setSig({...sig,signal_type:e.target.value})} />
          <input type="date" className="border rounded px-2 py-1" value={sig.observed_date} onChange={e=>setSig({...sig,observed_date:e.target.value})} />
          <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Description" value={sig.description} onChange={e=>setSig({...sig,description:e.target.value})} />
          <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Evidence URL" value={sig.evidence_url} onChange={e=>setSig({...sig,evidence_url:e.target.value})} />
          <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={sig.verified} onChange={e=>setSig({...sig,verified:e.target.checked})} /> Verified</label>
          <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={sig.hypothesis} onChange={e=>setSig({...sig,hypothesis:e.target.checked})} /> Hypothesis</label>
        </div>
        <button onClick={() => addSig.mutate(sig)} disabled={!sig.description} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Add signal</button>
        <div className="space-y-1">
          {(signals||[]).map((s:any)=>(
            <div key={s.id} className="text-sm border-b py-1">
              <b>{s.signal_type || 'Signal'}</b> {s.verified ? '(verified)' : s.hypothesis ? '(hypothesis)' : ''} — {s.description}
              {s.evidence_url && <div className="text-xs text-slate-500">{s.evidence_url} {s.observed_date ? '· ' + s.observed_date : ''}</div>}
            </div>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-3">
        <h2 className="font-semibold">Qualification assessment</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {Object.keys(q).map(k => (
            <div key={k}>
              <label className="text-xs text-slate-500">{k.replace(/_/g,' ')}</label>
              <input className="border rounded px-2 py-1 w-full" value={(q as any)[k]} onChange={e=>setQ({...q,[k]:e.target.value})} />
            </div>
          ))}
        </div>
        <button onClick={() => addQual.mutate(q)} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Save assessment</button>
        <div className="space-y-1">
          {(quals||[]).map((qa:any)=>(
            <div key={qa.id} className="text-sm border-b py-1">
              <b>{qa.classification}</b> — {qa.classification_reason}
              <div className="text-xs text-slate-500">Gap: {qa.gap_summary || '—'}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
