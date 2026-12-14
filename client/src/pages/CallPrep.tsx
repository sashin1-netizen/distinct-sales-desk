import { useParams, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function CallPrep() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: companies } = useQuery({ queryKey: ['companies-all2'], queryFn: () => api('/api/companies?limit=1000') })
  const { data: prep, isLoading } = useQuery({ queryKey: ['callprep', id], queryFn: () => api(`/api/callprep/${id}`), enabled: !!id })
  const [aiBrief, setAiBrief] = useState('')
  const [aiSrc, setAiSrc] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const genAi = async () => {
    setAiLoading(true)
    try { const r = await api('/api/ai/callprep', { method: 'POST', body: JSON.stringify({ company_id: Number(id) }) }); setAiBrief(r.text); setAiSrc(r.source + (r.provider ? ' · ' + r.provider : '')) }
    catch (e: any) { setAiBrief('Error: ' + e.message) }
    setAiLoading(false)
  }
  if (!id) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Call preparation</h1>
        <p className="text-sm text-slate-500">Select a firm to generate a call card.</p>
        <select className="border rounded px-2 py-1 w-full max-w-md" onChange={e => { if (e.target.value) nav(`/callprep/${e.target.value}`) }}>
          <option value="">Choose a firm...</option>
          {(companies?.rows||[]).map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
    )
  }
  if (isLoading) return <div>Loading call card...</div>
  if (!prep) return <div>Not found.</div>
  const sections: [string, any][] = [
    ['Firm overview', prep.firm_overview],
    ['Size & evidence', prep.size_evidence],
    ['Contact', prep.contact],
    ['Phone', prep.phone],
    ['Previous conversations', prep.previous_conversations],
    ['Previous objections', prep.previous_objections],
    ['Agency', prep.agency],
    ['Buying signals', prep.buying_signals],
    ['Talking points', (prep.talking_points||[]).map((t:string,i:number)=>`${i+1}. ${t}`).join('\n')],
    ['Opening', prep.opening],
    ['Gatekeeper script', prep.gatekeeper_script],
    ['Decision-maker script', prep.decision_maker_script],
    ['Discovery questions', (prep.discovery_questions||[]).map((q:string,i:number)=>`${i+1}. ${q}`).join('\n')],
    ['Possible objections', (prep.possible_objections||[]).join(', ')],
    ['Objection responses', prep.objection_responses],
    ['Case studies', (prep.case_studies||[]).join('\n')],
    ['Close (7 revenue opportunities)', prep.close],
    ['Follow-up email', prep.followup_email],
    ['Restrictions / dial clearance', prep.restrictions + ' | ' + prep.dial_clearance],
  ]
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Call card</h1>
        <button onClick={() => nav('/callprep')} className="text-sm bg-slate-200 px-3 py-1 rounded">Change firm</button>
      </div>
      <div className="bg-white rounded-lg shadow p-4 space-y-2 mb-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">AI call brief</h2>
          <button onClick={genAi} disabled={aiLoading} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">{aiLoading ? 'Generating...' : 'Generate with AI'}</button>
        </div>
        {aiSrc && <div className="text-xs text-slate-500">Source: {aiSrc}</div>}
        {aiBrief && <pre className="text-sm whitespace-pre-wrap">{aiBrief}</pre>}
      </div>
      <div className="bg-white rounded-lg shadow divide-y">
        {sections.map(([k,v]) => (
          <div key={k} className="p-3">
            <div className="text-xs font-semibold text-brand-700 uppercase mb-1">{k}</div>
            <pre className="text-sm whitespace-pre-wrap font-sans">{v}</pre>
          </div>
        ))}
      </div>
    </div>
  )
}
