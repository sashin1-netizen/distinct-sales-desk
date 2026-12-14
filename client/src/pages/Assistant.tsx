import { useState } from 'react'
import { api } from '../lib/api'

export default function Assistant() {
  const [q, setQ] = useState('')
  const [answer, setAnswer] = useState('')
  const [src, setSrc] = useState('')
  const [loading, setLoading] = useState(false)
  const ask = async () => {
    if (!q.trim()) return
    setLoading(true)
    try {
      const r = await api('/api/ai/daily', { method: 'POST', body: JSON.stringify({ question: q }) })
      setAnswer(r.text); setSrc(r.source + (r.provider ? ' · ' + r.provider : ''))
    } catch (e: any) { setAnswer('Error: ' + e.message) }
    setLoading(false)
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Daily sales assistant</h1>
      <p className="text-sm text-slate-500">Ask about your pipeline, follow-ups, performance or next steps. Uses live CRM data.</p>
      <div className="bg-white rounded-lg shadow p-4 space-y-3">
        <textarea className="border rounded px-2 py-1 w-full" rows={3} placeholder="Who should I call next? What leads am I missing?" value={q} onChange={e => setQ(e.target.value)} />
        <button onClick={ask} disabled={loading || !q.trim()} className="bg-brand-600 text-white px-4 py-2 rounded text-sm">{loading ? 'Thinking...' : 'Ask'}</button>
      </div>
      {answer && (
        <div className="bg-white rounded-lg shadow p-4">
          {src && <div className="text-xs text-slate-500 mb-2">Source: {src}</div>}
          <pre className="text-sm whitespace-pre-wrap">{answer}</pre>
        </div>
      )}
    </div>
  )
}
