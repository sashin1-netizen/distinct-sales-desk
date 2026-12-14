import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Link } from 'react-router-dom'

const statusColor: Record<string,string> = {
  'Blocked': 'bg-red-100 text-red-700',
  'Research required': 'bg-amber-100 text-amber-700',
  'Compliance screening required': 'bg-amber-100 text-amber-700',
  'Manager approval required': 'bg-purple-100 text-purple-700',
  'Cleared to dial': 'bg-green-100 text-green-700',
  'Recommended': 'bg-blue-100 text-blue-700',
}

export default function NextBestCall() {
  const { data, isLoading } = useQuery({ queryKey: ['nbc'], queryFn: () => api('/api/next-best-call') })
  if (isLoading) return <div>Loading...</div>
  const top = data?.top
  if (!top) return <div className="bg-white rounded shadow p-4">No prospects found.</div>
  const c = top.company
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Next best call</h1>
      <div className="bg-white rounded-lg shadow p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">{c.name}</h2>
            <p className="text-sm text-slate-500">{top.primary_contact ? `${top.primary_contact.name} — ${top.primary_contact.title || ''}` : 'No contact'}</p>
            <p className="text-sm">Phone: {top.phone || '—'}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-brand-600">{top.score}</div>
            <div className="text-xs text-slate-500">score</div>
            <span className={`text-xs px-2 py-1 rounded ${statusColor[top.status] || 'bg-slate-100'}`}>{top.status}</span>
          </div>
        </div>
        <div>
          <h3 className="font-semibold text-sm mb-1">Why this prospect?</h3>
          <ul className="text-sm list-disc list-inside">{top.why_recommended.map((w:string,i:number)=><li key={i}>{w}</li>)}</ul>
        </div>
        <div>
          <h3 className="font-semibold text-sm mb-1">What happened previously</h3>
          <p className="text-sm text-slate-700">{top.previous}</p>
          {top.previous_objections && top.previous_objections !== 'None recorded' && <p className="text-sm text-amber-700">Objections: {top.previous_objections}</p>}
        </div>
        <div>
          <h3 className="font-semibold text-sm mb-1">What has changed</h3>
          <p className="text-sm text-slate-700">{top.what_changed}</p>
        </div>
        <div>
          <h3 className="font-semibold text-sm mb-1">What to discuss</h3>
          <ul className="text-sm list-disc list-inside">{top.talking_points.map((t:string,i:number)=><li key={i}>{t}</li>)}</ul>
        </div>
        <div>
          <h3 className="font-semibold text-sm mb-1">Next action</h3>
          <p className="text-sm">{top.next_action}</p>
        </div>
        <div>
          <h3 className="font-semibold text-sm mb-1">Dial clearance</h3>
          <p className="text-sm text-red-700">{top.dial_clearance}</p>
          {top.blocked_reasons.length > 0 && <ul className="text-sm text-red-700 list-disc list-inside">{top.blocked_reasons.map((b:string,i:number)=><li key={i}>{b}</li>)}</ul>}
          {top.research_reasons.length > 0 && <ul className="text-sm text-amber-700 list-disc list-inside">{top.research_reasons.map((b:string,i:number)=><li key={i}>{b}</li>)}</ul>}
        </div>
        <div className="flex gap-2 pt-2">
          <Link to={`/callprep/${c.id}`} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Open call prep</Link>
          <Link to={`/crm/${c.id}`} className="bg-slate-200 px-3 py-1 rounded text-sm">Open CRM record</Link>
        </div>
      </div>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">Top 5 recommended</h2>
        {(data?.top5||[]).map((x:any)=>(
          <div key={x.company.id} className="border-b py-2 text-sm flex justify-between">
            <span>{x.company.name} — {x.status}</span>
            <span className="font-bold">{x.score}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
