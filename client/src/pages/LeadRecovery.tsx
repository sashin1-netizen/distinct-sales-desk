import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Link } from 'react-router-dom'

export default function LeadRecovery() {
  const { data } = useQuery({ queryKey: ['recovery'], queryFn: () => api('/api/recovery') })
  const queue = data || []
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Lead recovery</h1>
      <p className="text-sm text-slate-500">{queue.length} prospects to re-engage.</p>
      <div className="space-y-3">
        {queue.map((q: any) => (
          <div key={q.company.id} className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <Link to={`/crm/${q.company.id}`} className="font-semibold text-brand-600 hover:underline">{q.company.name}</Link>
              <span className={`text-xs px-2 py-0.5 rounded ${q.company.traffic_light==='Green'?'bg-green-100 text-green-700':q.company.traffic_light==='Red'?'bg-red-100 text-red-700':'bg-amber-100 text-amber-700'}`}>{q.company.traffic_light}</span>
            </div>
            <div className="text-xs text-slate-500 mt-1">Detected: {(q.detected||[]).join(', ')}</div>
            <div className="text-sm mt-2"><b>Last call:</b> {q.last_call ? `${q.last_call.date} — ${q.last_call.outcome}` : 'none'}</div>
            <div className="text-sm"><b>Recommended:</b> {q.recommended_opening}</div>
            <div className="text-sm"><b>Next action:</b> {q.next_action}</div>
          </div>
        ))}
        {queue.length === 0 && <div className="bg-white rounded-lg shadow p-4 text-slate-500 text-sm">No recovery prospects found.</div>}
      </div>
    </div>
  )
}
