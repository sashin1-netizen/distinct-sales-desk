import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function CallLog() {
  const qc = useQueryClient()
  const { data: companies } = useQuery({ queryKey: ['companies-all'], queryFn: () => api('/api/companies?limit=1000') })
  const { data: calls } = useQuery({ queryKey: ['calls'], queryFn: () => api('/api/calls?limit=100') })
  const rows = companies?.rows || []
  const [form, setForm] = useState<any>({ company_id: '', contact_id: '', date: new Date().toISOString().slice(0,10), outcome: 'No answer', who_answered: '', discussed: '', objections: '', growth_priorities: '', marketing_situation: '', buying_signals: '', qualification: 'Unqualified', next_action: '', follow_up_date: '', touch_count_after: '' })
  const mut = useMutation({
    mutationFn: (b: any) => api('/api/calls', { method: 'POST', body: JSON.stringify(b) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['calls'] }); qc.invalidateQueries({ queryKey: ['stats'] }); alert('Call logged') },
  })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const payload = { ...form, company_id: Number(form.company_id), touch_count_after: form.touch_count_after ? Number(form.touch_count_after) : null }
    mut.mutate(payload)
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Call log</h1>
      <form onSubmit={submit} className="bg-white rounded-lg shadow p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <select className="border rounded px-2 py-1" value={form.company_id} onChange={e=>setForm({...form,company_id:e.target.value})} required>
          <option value="">Select firm...</option>
          {rows.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="date" className="border rounded px-2 py-1" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} />
        <select className="border rounded px-2 py-1" value={form.outcome} onChange={e=>setForm({...form,outcome:e.target.value})}>
          {['No answer','Voicemail','Gatekeeper','Conversation','Decision-maker reached','Meeting booked'].map(o=><option key={o}>{o}</option>)}
        </select>
        <input className="border rounded px-2 py-1" placeholder="Who answered" value={form.who_answered} onChange={e=>setForm({...form,who_answered:e.target.value})} />
        <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Discussed" value={form.discussed} onChange={e=>setForm({...form,discussed:e.target.value})} />
        <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Objections" value={form.objections} onChange={e=>setForm({...form,objections:e.target.value})} />
        <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Growth priorities" value={form.growth_priorities} onChange={e=>setForm({...form,growth_priorities:e.target.value})} />
        <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Marketing situation" value={form.marketing_situation} onChange={e=>setForm({...form,marketing_situation:e.target.value})} />
        <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Buying signals" value={form.buying_signals} onChange={e=>setForm({...form,buying_signals:e.target.value})} />
        <select className="border rounded px-2 py-1" value={form.qualification} onChange={e=>setForm({...form,qualification:e.target.value})}>
          {['Unqualified','Qualified suspect','Meeting booked','Opt-out','No opportunity'].map(o=><option key={o}>{o}</option>)}
        </select>
        <input className="border rounded px-2 py-1" placeholder="Touch count after" value={form.touch_count_after} onChange={e=>setForm({...form,touch_count_after:e.target.value})} />
        <input className="border rounded px-2 py-1 md:col-span-2" placeholder="Next action" value={form.next_action} onChange={e=>setForm({...form,next_action:e.target.value})} />
        <input type="date" className="border rounded px-2 py-1" value={form.follow_up_date} onChange={e=>setForm({...form,follow_up_date:e.target.value})} />
        <button type="submit" className="bg-brand-600 text-white px-4 py-2 rounded md:col-span-2">Log call</button>
      </form>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">Recent calls</h2>
        {(calls||[]).map((cl:any)=>(
          <div key={cl.id} className="border-b py-2 text-sm">
            <b>{cl.company_name}</b> — {cl.date} — {cl.outcome} {cl.qualification && `(${cl.qualification})`}
            {cl.discussed && <div className="text-slate-600">{cl.discussed}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}
