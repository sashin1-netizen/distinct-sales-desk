import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function FollowUps() {
  const qc = useQueryClient()
  const [status, setStatus] = useState('Open')
  const { data } = useQuery({ queryKey: ['followups', status], queryFn: () => api(`/api/followups?status=${status}`) })
  const upd = useMutation({ mutationFn: ({id,b}:any) => api(`/api/followups/${id}`, { method:'PUT', body: JSON.stringify(b) }), onSuccess: () => qc.invalidateQueries({ queryKey: ['followups'] }) })
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Follow-ups</h1>
      <div className="flex gap-2">
        {['Open','Done','Cancelled'].map(s => <button key={s} onClick={()=>setStatus(s)} className={`px-3 py-1 rounded text-sm ${status===s?'bg-brand-600 text-white':'bg-slate-200'}`}>{s}</button>)}
      </div>
      <div className="bg-white rounded-lg shadow">
        {(data||[]).map((f:any)=>(
          <div key={f.id} className="border-b p-3 text-sm flex items-center justify-between">
            <div>
              <b>{f.company_name}</b> — {f.agreed_date || 'no date'} — {f.reason}
              <div className="text-slate-600">{f.next_action}</div>
            </div>
            <div className="flex gap-2">
              {f.status==='Open' && <button onClick={()=>upd.mutate({id:f.id,b:{status:'Done',completed_at:new Date().toISOString()}})} className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">Done</button>}
            </div>
          </div>
        ))}
        {(data||[]).length===0 && <div className="p-4 text-slate-500 text-sm">No follow-ups.</div>}
      </div>
    </div>
  )
}
