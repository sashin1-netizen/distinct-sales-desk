import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Link } from 'react-router-dom'

export default function Dashboard() {
  const { data: stats } = useQuery({ queryKey: ['stats'], queryFn: () => api('/api/stats') })
  const { data: eod } = useQuery({ queryKey: ['eod'], queryFn: () => api('/api/reports/endofday') })
  const s = stats || {}
  const cards = [
    { label: 'Total prospects', value: s.total ?? 0 },
    { label: 'Green', value: s.green ?? 0 },
    { label: 'Amber', value: s.amber ?? 0 },
    { label: 'Red', value: s.red ?? 0 },
    { label: 'Calls today', value: s.callsToday ?? 0 },
    { label: 'Conversations', value: s.convos ?? 0 },
    { label: 'Meetings', value: s.meetings ?? 0 },
    { label: 'Qualified suspects', value: s.suspects ?? 0 },
    { label: 'Open follow-ups', value: s.openFollowups ?? 0 },
    { label: 'Overdue', value: s.overdue ?? 0 },
    { label: 'Awaiting qualification', value: s.pendingResearch ?? 0 },
    { label: 'Call → convo', value: s.callToConvo ?? 0 },
    { label: 'Convo → meeting', value: s.convoToMeeting ?? 0 },
  ]
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <Link to="/calling/next" className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg font-bold text-lg shadow hover:bg-blue-700">NEXT CALL</Link>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map(c => (
          <div key={c.label} className="bg-white rounded-lg shadow p-4">
            <div className="text-xs text-slate-500">{c.label}</div>
            <div className="text-2xl font-bold">{c.value}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="font-semibold mb-2">Daily target</h2>
          <p className="text-sm">Target: 100 calls. Completed: {s.callsToday ?? 0}. Remaining: {Math.max(0, 100 - (s.callsToday ?? 0))}.</p>
          <div className="mt-2 h-3 bg-slate-200 rounded">
            <div className="h-3 bg-brand-600 rounded" style={{ width: Math.min(100, ((s.callsToday ?? 0) / 100) * 100) + '%' }} />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="font-semibold mb-2">Quick links</h2>
          <div className="flex flex-wrap gap-2">
            <Link to="/recovery" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Lead recovery</Link>
            <Link to="/crm" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">CRM</Link>
            <Link to="/followups" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Follow-ups</Link>
            <Link to="/reports" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Reports</Link>
            <Link to="/assistant" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Ask the desk</Link>
            <Link to="/next" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Next best call</Link>
            <Link to="/research" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Prospect Research</Link>
            <Link to="/calling" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">Calling Workbench</Link>
            <Link to="/assistant" className="text-sm bg-brand-100 text-brand-700 px-3 py-1 rounded">AI Health</Link>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">End-of-day report (today)</h2>
        <pre className="text-xs whitespace-pre-wrap">{eod?.text || 'Loading...'}</pre>
      </div>
    </div>
  )
}
