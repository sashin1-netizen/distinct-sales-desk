import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'

const TEMPLATES: Record<string, (c: any, contact: string) => string> = {
  'Post-call follow-up': (c, contact) => `Subject: Following up — ${c.name}\n\nHi ${contact},\n\nThanks for your time today. As discussed, I'd welcome 20 minutes to review your customer journey and identify seven revenue opportunities you could implement within 30 days.\n\nBest regards,\nSashin\nDistinct Strategies`,
  'Meeting confirmation': (c, contact) => `Subject: Meeting confirmation — ${c.name}\n\nHi ${contact},\n\nConfirming our meeting. I'll send an agenda beforehand.\n\nBest regards,\nSashin\nDistinct Strategies`,
  'Missed callback': (c, contact) => `Subject: Following up — ${c.name}\n\nHi ${contact},\n\nI tried to reach you earlier. Happy to call at a time that suits you. What works best?\n\nBest regards,\nSashin\nDistinct Strategies`,
  'Qualified suspect follow-up': (c, contact) => `Subject: Next steps — ${c.name}\n\nHi ${contact},\n\nFollowing our conversation, I'm sharing the case study we discussed. I'll also pass this to Dan for review.\n\nBest regards,\nSashin\nDistinct Strategies`,
  'New marketing manager': (c, contact) => `Subject: Congratulations on the new role — ${c.name}\n\nHi ${contact},\n\nCongratulations on your new role. I work exclusively with law firms and would welcome a short call to understand your priorities for 2027.\n\nBest regards,\nSashin\nDistinct Strategies`,
}

export default function EmailAssistant() {
  const [type, setType] = useState('Post-call follow-up')
  const [companyId, setCompanyId] = useState('')
  const [context, setContext] = useState('')
  const [aiText, setAiText] = useState('')
  const [src, setSrc] = useState('')
  const { data: companies } = useQuery({ queryKey: ['companies-all3'], queryFn: () => api('/api/companies?limit=1000') })
  const company = (companies?.rows || []).find((c: any) => String(c.id) === companyId)
  const contact = 'there'
  const templateText = company ? TEMPLATES[type](company, contact) : 'Select a firm to generate an email.'
  const draft = async () => {
    try {
      const r = await api('/api/ai/email', { method: 'POST', body: JSON.stringify({ company_id: companyId ? Number(companyId) : undefined, context }) })
      setAiText(r.text); setSrc(r.source + (r.provider ? ' · ' + r.provider : ''))
    } catch (e: any) { setAiText('Error: ' + e.message) }
  }
  const text = aiText || templateText
  const copy = () => { navigator.clipboard.writeText(text); alert('Copied') }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Email assistant</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <select className="border rounded px-2 py-1" value={type} onChange={e => setType(e.target.value)}>
          {Object.keys(TEMPLATES).map(t => <option key={t}>{t}</option>)}
        </select>
        <select className="border rounded px-2 py-1" value={companyId} onChange={e => setCompanyId(e.target.value)}>
          <option value="">Select firm...</option>
          {(companies?.rows || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <textarea className="border rounded px-2 py-1 w-full" rows={3} placeholder="Context / what happened (optional)" value={context} onChange={e => setContext(e.target.value)} />
      <div className="flex gap-2">
        <button onClick={draft} disabled={!companyId} className="bg-brand-600 text-white px-3 py-1 rounded text-sm">Generate with AI</button>
        <button onClick={() => { setAiText(''); setSrc('') }} className="bg-slate-200 px-3 py-1 rounded text-sm">Use template</button>
      </div>
      {src && <div className="text-xs text-slate-500">Source: {src}</div>}
      <div className="bg-white rounded-lg shadow p-4">
        <pre className="text-sm whitespace-pre-wrap">{text}</pre>
        <button onClick={copy} className="mt-3 bg-brand-600 text-white px-3 py-1 rounded text-sm">Copy</button>
      </div>
    </div>
  )
}
