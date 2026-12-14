import { useEffect, useState } from 'react'
import { api } from '../lib/api'

const STATUSES = ['Not Started', 'Research In Progress', 'Evidence Found', 'Awaiting Verification', 'Conflicting Evidence', 'Outdated Evidence', 'Qualified', 'Not Qualified', 'Research Blocked']

export default function Research() {
  const [dashboard, setDashboard] = useState<any>(null)
  const [firms, setFirms] = useState<any[]>([])
  const [selected, setSelected] = useState<any>(null)
  const [detail, setDetail] = useState<any>(null)
  const [form, setForm] = useState<any>({})
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [filter, setFilter] = useState('All')

  const load = async () => {
    try {
      const [d, f] = await Promise.all([api('/api/research/dashboard'), api('/api/research')])
      setDashboard(d); setFirms(f || [])
    } catch (e: any) { setMsg(e.message) }
  }

  useEffect(() => { load() }, [])

  const openFirm = async (f: any) => {
    setSelected(f)
    try {
      const d = await api('/api/research/' + f.company.id)
      setDetail(d)
      setForm(d.research || { research_status: 'Not Started', confidence: 'Unverified', evidence_status: 'Not Started' })
    } catch (e: any) { setMsg(e.message) }
  }

  const save = async () => {
    if (!selected) return
    setSaving(true); setMsg('')
    try {
      const r = await api('/api/research/' + selected.company.id, { method: 'POST', body: JSON.stringify(form) })
      setMsg('Saved. Clearance: ' + (r.clearance?.eligible ? 'Cleared' : 'Not cleared'))
      await openFirm(selected)
      await load()
    } catch (e: any) { setMsg(e.message) } finally { setSaving(false) }
  }

  const filtered = filter === 'All' ? firms : firms.filter(f => (f.research_status || 'Not Started') === filter)

  if (selected && detail) {
    const c = detail.company
    return (
      <div className="space-y-4">
        <button onClick={() => { setSelected(null); setDetail(null) }} className="text-sm text-blue-600 hover:underline">← Back to list</button>
        <h2 className="text-xl font-bold text-slate-800">{c.name}</h2>
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold">Research record</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label className="text-xs font-medium">Legal name</label><input value={form.legal_name || ''} onChange={e => setForm({ ...form, legal_name: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Website</label><input value={form.website || c.website || ''} onChange={e => setForm({ ...form, website: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Location</label><input value={form.location || c.location || ''} onChange={e => setForm({ ...form, location: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Firm type</label><input value={form.firm_type || ''} onChange={e => setForm({ ...form, firm_type: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" placeholder="Solicitors / Chambers / etc." /></div>
            <div><label className="text-xs font-medium">Practice areas</label><input value={form.practice_areas || c.practice_areas || ''} onChange={e => setForm({ ...form, practice_areas: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Employee headcount</label><input type="number" value={form.employee_headcount ?? ''} onChange={e => setForm({ ...form, employee_headcount: e.target.value ? Number(e.target.value) : null })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Headcount source</label><input value={form.headcount_source || ''} onChange={e => setForm({ ...form, headcount_source: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" placeholder="Official website / filing / report" /></div>
            <div><label className="text-xs font-medium">Source URL</label><input value={form.source_url || ''} onChange={e => setForm({ ...form, source_url: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Verification date</label><input type="date" value={form.verification_date || ''} onChange={e => setForm({ ...form, verification_date: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Confidence</label>
              <select value={form.confidence || 'Unverified'} onChange={e => setForm({ ...form, confidence: e.target.value })} className="w-full border rounded px-2 py-1 text-sm">
                {['Verified', 'Partially verified', 'Unverified', 'Outdated', 'Conflicting'].map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            <div><label className="text-xs font-medium">Evidence status</label>
              <select value={form.evidence_status || 'Not Started'} onChange={e => setForm({ ...form, evidence_status: e.target.value })} className="w-full border rounded px-2 py-1 text-sm">
                {['Not Started', 'Evidence Found', 'Awaiting Verification', 'Conflicting Evidence', 'Outdated Evidence', 'Qualified'].map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            <div><label className="text-xs font-medium">Research status</label>
              <select value={form.research_status || 'Not Started'} onChange={e => setForm({ ...form, research_status: e.target.value })} className="w-full border rounded px-2 py-1 text-sm">
                {STATUSES.map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          </div>
          <h3 className="font-semibold mt-3">Contact verification</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label className="text-xs font-medium">Best contact name</label><input value={form.best_contact_name || ''} onChange={e => setForm({ ...form, best_contact_name: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Contact title</label><input value={form.contact_title || ''} onChange={e => setForm({ ...form, contact_title: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Employer attribution</label><input value={form.employer_attribution || ''} onChange={e => setForm({ ...form, employer_attribution: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Role verification source</label><input value={form.role_verification_source || ''} onChange={e => setForm({ ...form, role_verification_source: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Role verification date</label><input type="date" value={form.role_verification_date || ''} onChange={e => setForm({ ...form, role_verification_date: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
          </div>
          <h3 className="font-semibold mt-3">Telephone route verification</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label className="text-xs font-medium">Phone number</label><input value={form.phone_number || ''} onChange={e => setForm({ ...form, phone_number: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Route type</label>
              <select value={form.route_type || ''} onChange={e => setForm({ ...form, route_type: e.target.value })} className="w-full border rounded px-2 py-1 text-sm">
                <option value="">Select...</option>
                <option value="personal DDI">Personal DDI</option>
                <option value="shared office">Shared office</option>
              </select>
            </div>
            <div><label className="text-xs font-medium">Route verification source</label><input value={form.route_verification_source || ''} onChange={e => setForm({ ...form, route_verification_source: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Route verification date</label><input type="date" value={form.route_verification_date || ''} onChange={e => setForm({ ...form, route_verification_date: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Staffing info</label><input value={form.route_staffing_info || ''} onChange={e => setForm({ ...form, route_staffing_info: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div className="flex items-center gap-2"><input type="checkbox" checked={!!form.route_eligible} onChange={e => setForm({ ...form, route_eligible: e.target.checked ? 1 : 0 })} /><label className="text-xs">Route eligible</label></div>
          </div>
          <div className="mt-3"><label className="text-xs font-medium">Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={3} /></div>
          <div className="mt-3 flex gap-2">
            <button onClick={save} disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50">{saving ? 'Saving...' : 'Save research'}</button>
          </div>
          {msg && <div className="text-sm text-slate-700">{msg}</div>}
          <div className="mt-2 text-sm">
            <span className="font-medium">Clearance: </span>
            {detail.clearance?.eligible ? '✅ Cleared' : '⛔ ' + (detail.clearance?.reasons?.join('; ') || 'Not cleared')}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-800">Prospect Research & Qualification</h2>
      {msg && <div className="bg-red-50 border border-red-200 text-red-700 rounded p-3 text-sm">{msg}</div>}

      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Total firms', value: dashboard.total_firms },
            { label: 'Verified headcount', value: dashboard.verified_headcount },
            { label: 'Missing headcount', value: dashboard.missing_headcount },
            { label: 'Conflicting evidence', value: dashboard.conflicting_evidence },
            { label: 'Outdated evidence', value: dashboard.outdated_evidence },
            { label: 'Missing contact', value: dashboard.missing_contact },
            { label: 'Missing role', value: dashboard.missing_role },
            { label: 'Missing phone', value: dashboard.missing_phone },
            { label: 'Personal DDI', value: dashboard.personal_ddi },
            { label: 'Shared office', value: dashboard.shared_office },
            { label: 'Restricted', value: dashboard.restricted },
            { label: 'Cleared for calling', value: dashboard.cleared_for_calling },
          ].map(c => (
            <div key={c.label} className="bg-white rounded-lg border p-3">
              <div className="text-xs text-slate-500">{c.label}</div>
              <div className="text-xl font-bold">{c.value}</div>
            </div>
          ))}
        </div>
      )}

      {dashboard?.by_status && (
        <div className="bg-white rounded-lg border p-4">
          <h3 className="font-semibold mb-2">By research status</h3>
          <div className="flex flex-wrap gap-2">
            {Object.entries(dashboard.by_status).map(([k, v]: any) => (
              <span key={k} className="text-xs bg-slate-100 rounded px-2 py-1">{k}: {v}</span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        <label className="text-sm">Filter:</label>
        <select value={filter} onChange={e => setFilter(e.target.value)} className="border rounded px-2 py-1 text-sm">
          <option value="All">All</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-lg border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left p-2">Firm</th>
              <th className="text-left p-2">Location</th>
              <th className="text-left p-2">Employees</th>
              <th className="text-left p-2">Status</th>
              <th className="text-left p-2">Clearance</th>
              <th className="text-left p-2"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((f: any) => (
              <tr key={f.company.id} className="border-t">
                <td className="p-2">{f.company.name}</td>
                <td className="p-2">{f.company.location || '—'}</td>
                <td className="p-2">{f.company.employees ?? '—'}</td>
                <td className="p-2">{f.research_status}</td>
                <td className="p-2">{f.clearance?.eligible ? '✅' : '⛔'}</td>
                <td className="p-2"><button onClick={() => openFirm(f)} className="text-blue-600 hover:underline text-xs">Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}