import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function Coach() {
  const [text, setText] = useState('')
  const [companyId, setCompanyId] = useState('')
  const mut = useMutation({ mutationFn: (b: any) => api('/api/ai/coach', { method: 'POST', body: JSON.stringify(b) }) })
  const a = mut.data
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">AI call coach</h1>
      <p className="text-sm text-slate-500">Uses the configured AI provider, with rule-based fallback. Paste what the prospect said.</p>
      <div className="bg-white rounded-lg shadow p-4 space-y-3">
        <input className="border rounded px-2 py-1 w-full" placeholder="Company ID (optional)" value={companyId} onChange={e=>setCompanyId(e.target.value)} />
        <textarea className="border rounded px-2 py-1 w-full" rows={4} placeholder="Paste what the prospect just said..." value={text} onChange={e=>setText(e.target.value)} />
        <button onClick={() => mut.mutate({ company_id: companyId ? Number(companyId) : undefined, prospect_text: text })} disabled={!text || mut.isPending} className="bg-brand-600 text-white px-4 py-2 rounded text-sm">{mut.isPending?'Analysing...':'Analyse'}</button>
      </div>
      {a && (
        <div className="bg-white rounded-lg shadow p-4 space-y-2 text-sm">
          <div><b>Source:</b> <span className="text-xs px-2 py-0.5 rounded bg-slate-100">{a.source || 'unknown'}{a.provider ? ' · ' + a.provider : ''}</span></div>
          <div><b>What they mean:</b> {a.what_they_mean || a.what_they_communicate}</div>
          <div><b>Likely objection/signal:</b> {a.likely_objection_or_signal}</div>
          <div><b>Best response:</b> {a.best_response || a.suggested_response}</div>
          <div><b>Next question:</b> {a.next_question}</div>
          {a.case_study && <div><b>Case study:</b> {a.case_study}</div>}
          <div><b>Listen for:</b> {a.listen_for}</div>
          <div><b>Recommended outcome:</b> {a.recommended_outcome}</div>
          <div><b>Continue discovery:</b> {a.continue_discovery ? 'Yes' : 'No'}</div>
          {a.error && <div className="text-xs text-red-500">{a.error}</div>}
        </div>
      )}
    </div>
  )
}
