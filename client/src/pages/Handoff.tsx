import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function Handoff() {
  const { data } = useQuery({ queryKey: ['suspects'], queryFn: () => api('/api/suspects') })
  const [selected, setSelected] = useState<number | null>(null)
  const { data: report } = useQuery({ queryKey: ['handoff', selected], queryFn: () => api(`/api/handoff/${selected}`), enabled: !!selected })
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Dan's qualified suspect handoff</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="font-semibold mb-2">Suspects</h2>
          {(data||[]).map((s:any)=>(
            <button key={s.id} onClick={()=>setSelected(s.id)} className={`block w-full text-left p-2 rounded text-sm ${selected===s.id?'bg-brand-100':'hover:bg-slate-50'}`}>
              <b>{s.company_name}</b> — {s.status} — {new Date(s.created_at).toLocaleDateString()}
            </button>
          ))}
          {(data||[]).length===0 && <p className="text-sm text-slate-500">No suspects yet.</p>}
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          {report ? <>
            <button onClick={() => { navigator.clipboard.writeText(report.report); alert('Copied') }} className="mb-2 bg-brand-600 text-white px-3 py-1 rounded text-sm">Copy report</button>
            <pre className="text-sm whitespace-pre-wrap">{report.report}</pre>
          </> : <p className="text-sm text-slate-500">Select a suspect to view the handoff report.</p>}
        </div>
      </div>
    </div>
  )
}
