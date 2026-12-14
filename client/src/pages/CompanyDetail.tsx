import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function CompanyDetail() {
  const { id } = useParams()
  const qc = useQueryClient()
  const nav = useNavigate()
  const { data } = useQuery({ queryKey: ['company', id], queryFn: () => api(`/api/companies/${id}`) })
  const [edit, setEdit] = useState<any>(null)
  const saveMut = useMutation({
    mutationFn: (b: any) => api(`/api/companies/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company', id] }); setEdit(null) },
  })
  if (!data) return <div>Loading...</div>
  const c = data.company
  const form = edit || { traffic_light: c.traffic_light, traffic_reason: c.traffic_reason, next_action: c.next_action, follow_up_date: c.follow_up_date, qualification_status: c.qualification_status, calling_restrictions: c.calling_restrictions, restriction_reason: c.restriction_reason, notes: c.notes }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{c.name}</h1>
        <div className="flex gap-2">
          <Link to={`/callprep/${id}`} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Call prep</Link>
          <button onClick={() => nav('/crm')} className="text-sm bg-slate-200 px-3 py-1 rounded">Back</button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg shadow p-4 space-y-2">
          <h2 className="font-semibold">Details</h2>
          <div className="text-sm space-y-1">
            <div><b>Website:</b> {c.website || '—'}</div>
            <div><b>Location:</b> {c.location || '—'} {c.country ? `(${c.country})` : ''}</div>
            <div><b>Employees:</b> {c.employees ?? '—'} {c.employees_evidence ? `— ${c.employees_evidence}` : ''}</div>
            <div><b>Practice areas:</b> {c.practice_areas || '—'}</div>
            <div><b>Marketing:</b> {c.marketing_info || '—'}</div>
            <div><b>Agency:</b> {c.existing_agency || '—'}</div>
            <div><b>SEO:</b> {c.seo_info || '—'}</div>
            <div><b>PPC:</b> {c.ppc_info || '—'}</div>
            <div><b>Website info:</b> {c.website_info || '—'}</div>
            <div><b>Growth signals:</b> {c.growth_signals || '—'}</div>
            <div><b>Recruitment:</b> {c.recruitment_signals || '—'}</div>
            <div><b>Source:</b> {c.source || '—'}</div>
            <div><b>Last verified:</b> {c.last_verified || '—'}</div>
            <div><b>Touch count:</b> {c.touch_count}</div>
            <div><b>Last outcome:</b> {c.last_outcome || '—'}</div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 space-y-2">
          <h2 className="font-semibold">Qualification & restrictions</h2>
          <div className="space-y-2">
            <label className="block text-xs text-slate-500">Traffic light</label>
            <select className="w-full border rounded px-2 py-1" value={form.traffic_light} onChange={e=>setEdit({...form, traffic_light: e.target.value})}>
              <option>Green</option><option>Amber</option><option>Red</option>
            </select>
            <label className="block text-xs text-slate-500">Reason</label>
            <textarea className="w-full border rounded px-2 py-1" rows={2} value={form.traffic_reason || ''} onChange={e=>setEdit({...form, traffic_reason: e.target.value})} />
            <label className="block text-xs text-slate-500">Next action</label>
            <textarea className="w-full border rounded px-2 py-1" rows={2} value={form.next_action || ''} onChange={e=>setEdit({...form, next_action: e.target.value})} />
            <label className="block text-xs text-slate-500">Follow-up date</label>
            <input type="date" className="w-full border rounded px-2 py-1" value={form.follow_up_date || ''} onChange={e=>setEdit({...form, follow_up_date: e.target.value})} />
            <label className="block text-xs text-slate-500">Qualification status</label>
            <input className="w-full border rounded px-2 py-1" value={form.qualification_status || ''} onChange={e=>setEdit({...form, qualification_status: e.target.value})} />
            <label className="block text-xs text-slate-500">Calling restrictions</label>
            <input className="w-full border rounded px-2 py-1" value={form.calling_restrictions || ''} onChange={e=>setEdit({...form, calling_restrictions: e.target.value})} />
            <label className="block text-xs text-slate-500">Restriction reason</label>
            <textarea className="w-full border rounded px-2 py-1" rows={2} value={form.restriction_reason || ''} onChange={e=>setEdit({...form, restriction_reason: e.target.value})} />
            <label className="block text-xs text-slate-500">Notes</label>
            <textarea className="w-full border rounded px-2 py-1" rows={3} value={form.notes || ''} onChange={e=>setEdit({...form, notes: e.target.value})} />
            {edit && (
              <div className="flex gap-2">
                <button onClick={() => saveMut.mutate(form)} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Save</button>
                <button onClick={() => setEdit(null)} className="bg-slate-200 px-3 py-1 rounded text-sm">Cancel</button>
              </div>
            )}
            {!edit && <button onClick={() => setEdit(form)} className="bg-slate-200 px-3 py-1 rounded text-sm">Edit</button>}
          </div>
        </div>
      </div>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">Contacts</h2>
        <Contacts companyId={id!} contacts={data.contacts} qc={qc} />
      </div>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">Call history</h2>
        {data.calls.length === 0 && <p className="text-sm text-slate-500">No calls yet.</p>}
        {data.calls.map((cl: any) => (
          <div key={cl.id} className="border-b py-2 text-sm">
            <div className="font-medium">{cl.date} — {cl.outcome || '—'}</div>
            <div className="text-slate-600">{cl.discussed}</div>
            {cl.objections && <div className="text-amber-700">Objection: {cl.objections}</div>}
            {cl.next_action && <div className="text-slate-500">Next: {cl.next_action}</div>}
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">Follow-ups</h2>
        {data.followups.length === 0 && <p className="text-sm text-slate-500">None.</p>}
        {data.followups.map((f: any) => (
          <div key={f.id} className="border-b py-2 text-sm flex justify-between">
            <div>{f.agreed_date} — {f.reason} — {f.next_action}</div>
            <span className="text-xs">{f.status}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Contacts({ companyId, contacts, qc }: any) {
  const [form, setForm] = useState({ name: '', title: '', email: '', phone_direct: '', phone_main: '', is_primary: false })
  const addMut = useMutation({
    mutationFn: (b: any) => api(`/api/companies/${companyId}/contacts`, { method: 'POST', body: JSON.stringify(b) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company', companyId] }); setForm({ name: '', title: '', email: '', phone_direct: '', phone_main: '', is_primary: false }) },
  })
  return (
    <div className="space-y-2">
      {contacts.map((ct: any) => (
        <div key={ct.id} className="text-sm border-b py-1">
          <b>{ct.name}</b> {ct.title && `— ${ct.title}`} {ct.is_primary ? '(primary)' : ''}
          <div className="text-slate-500">{[ct.email, ct.phone_direct, ct.phone_main].filter(Boolean).join(' | ')}</div>
        </div>
      ))}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2">
        <input className="border rounded px-2 py-1 text-sm" placeholder="Name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} />
        <input className="border rounded px-2 py-1 text-sm" placeholder="Title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} />
        <input className="border rounded px-2 py-1 text-sm" placeholder="Email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} />
        <input className="border rounded px-2 py-1 text-sm" placeholder="Direct dial" value={form.phone_direct} onChange={e=>setForm({...form,phone_direct:e.target.value})} />
        <input className="border rounded px-2 py-1 text-sm" placeholder="Main phone" value={form.phone_main} onChange={e=>setForm({...form,phone_main:e.target.value})} />
        <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={form.is_primary} onChange={e=>setForm({...form,is_primary:e.target.checked})} /> Primary</label>
      </div>
      <button onClick={() => addMut.mutate(form)} disabled={!form.name} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Add contact</button>
    </div>
  )
}
