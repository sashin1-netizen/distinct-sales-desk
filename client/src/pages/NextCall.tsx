import { useState, useEffect } from 'react'
import { api } from '../lib/api'
import { Link } from 'react-router-dom'

export default function NextCall() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [skipped, setSkipped] = useState<number[]>([])
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [saveMsg, setSaveMsg] = useState('')
  const [teleprompter, setTeleprompter] = useState(false)
  const [notes, setNotes] = useState<any>({})
  const [coachSuggestion, setCoachSuggestion] = useState('')
  const [coachSource, setCoachSource] = useState('')
  const [coachLoading, setCoachLoading] = useState(false)
  const [wrapForm, setWrapForm] = useState<any>({ date: new Date().toISOString().slice(0,10), outcome: '', who_answered: '', discussed: '', objections: '', growth_priorities: '', marketing_situation: '', buying_signals: '', qualification: '', next_action: '', follow_up_date: '', touch_count_after: '', objection_type: '', removal_request: false })
  const [saving, setSaving] = useState(false)
  const [reviewNotes, setReviewNotes] = useState('')
  const [score, setScore] = useState<any>(null)

  const load = async (skipList?: number[]) => {
    setLoading(true); setError(''); setData(null); setSessionId(null); setSaveMsg('')
    try {
      const skip = (skipList || skipped).join(',')
      const r = await api('/api/calling/next' + (skip ? '?skip=' + skip : ''))
      setData(r)
    } catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }

  useEffect(() => { load([]) }, [])

  const skipCurrent = () => {
    if (!data?.preparation?.firm?.id) return
    const newSkipped = [...skipped, data.preparation.firm.id]
    setSkipped(newSkipped)
    load(newSkipped)
  }

  const startSession = async () => {
    if (!data?.preparation) return
    const p = data.preparation
    try {
      const r = await api('/api/calling/session/start', { method: 'POST', body: JSON.stringify({ company_id: p.firm.id, contact_id: p.contact?.id, mode: 'live' }) })
      setSessionId(r.session_id)
      setSaveMsg('Session started. Dial manually — this is not proof of a call.')
    } catch (e: any) { setError(e.message) }
  }

  const saveNotes = async () => {
    if (!sessionId) return
    try { await api('/api/calling/session/' + sessionId + '/notes', { method: 'PATCH', body: JSON.stringify({ notes }) }) } catch {}
  }

  const submitOutcome = async () => {
    if (!sessionId) { setError('Start a session first'); return }
    if (!wrapForm.outcome || !wrapForm.date) { setError('Outcome and date required'); return }
    setSaving(true); setError(''); setSaveMsg('')
    try {
      const r = await api('/api/calling/session/' + sessionId + '/outcome', { method: 'POST', body: JSON.stringify({ ...wrapForm, contact_id: data?.preparation?.contact?.id, touch_count_after: wrapForm.touch_count_after ? Number(wrapForm.touch_count_after) : undefined, removal_request: wrapForm.removal_request }) })
      setSaveMsg('Call outcome saved. Call log ID: ' + r.call_log_id + (r.duplicate ? ' (duplicate ignored)' : ''))
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  const askCoach = async () => {
    if (!data?.preparation) return
    setCoachLoading(true)
    try {
      const r = await api('/api/calling/coach', { method: 'POST', body: JSON.stringify({ firm_id: data.preparation.firm.id, stage: 'discovery', notes, question: 'What should I say or ask next?' }) })
      setCoachSuggestion(r.suggestion || '')
      setCoachSource(r.source || '')
    } catch (e: any) { setError(e.message) } finally { setCoachLoading(false) }
  }

  const runScore = async () => {
    try {
      const r = await api('/api/calling/review-score', { method: 'POST', body: JSON.stringify({ notes: reviewNotes }) })
      setScore(r.score)
    } catch (e: any) { setError(e.message) }
  }

  const copy = (t: string) => { try { navigator.clipboard.writeText(t) } catch {} }

  if (loading) return <div className="p-6 text-slate-500">Selecting next prospect...</div>
  if (error) return <div className="bg-red-50 border border-red-200 text-red-700 rounded p-3 text-sm">{error}</div>

  if (!data) return null

  if (!data.found) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Next Call</h2>
        <div className="bg-amber-50 border border-amber-200 rounded p-4">
          <div className="font-semibold text-amber-800">NO CALL-READY PROSPECTS AVAILABLE</div>
          <p className="text-sm text-amber-700 mt-2">Reasons:</p>
          <ul className="text-sm text-amber-700 list-disc list-inside mt-1">
            {data.blockers && Object.entries(data.blockers).map(([k,v]: any) => v > 0 ? <li key={k}>{k.replace(/_/g,' ')}: {v}</li> : null)}
          </ul>
        </div>
        <button onClick={() => load([])} className="bg-blue-600 text-white px-4 py-2 rounded text-sm">Refresh</button>
      </div>
    )
  }

  const p = data.preparation
  const script = p.script

  if (teleprompter) {
    return (
      <div className="fixed inset-0 bg-slate-900 text-white z-50 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-slate-400">TELEPROMPTER — {p.firm.name} — {p.contact?.name}</div>
            <button onClick={() => setTeleprompter(false)} className="bg-slate-700 px-3 py-1 rounded text-sm">Exit</button>
          </div>
          <div className="mb-2 text-xs text-amber-400">Clearance: {p.clearance?.eligible ? 'Cleared' : 'Not cleared'} | Attempts: {p.previous_activity?.lifetime_attempts}/15 | Route: {p.route_type}</div>
          <div className="text-2xl leading-relaxed whitespace-pre-wrap mb-6">{script?.opening}</div>
          {script?.relevance && <div className="text-xl leading-relaxed whitespace-pre-wrap mb-6 text-slate-300">{script.relevance}</div>}
          {script?.stages?.map((s: any, i: number) => (
            <div key={i} className="mb-4 border-l-4 border-blue-500 pl-4">
              <div className="text-lg font-bold text-blue-400">{s.stage}</div>
              <div className="text-base whitespace-pre-wrap text-slate-200">{s.body}</div>
            </div>
          ))}
          <div className="mt-6 text-sm text-slate-400">Press Esc or click Exit to return.</div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold text-slate-800">Next Call</h2>
        <div className="flex items-center gap-2">
          <button onClick={skipCurrent} className="bg-slate-200 text-slate-700 px-3 py-1.5 rounded text-sm">Skip (record reason)</button>
          <button onClick={() => setTeleprompter(true)} className="bg-slate-800 text-white px-3 py-1.5 rounded text-sm">Teleprompter</button>
          <button onClick={() => load(skipped)} className="bg-blue-600 text-white px-3 py-1.5 rounded text-sm">Refresh</button>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded p-3 text-sm">{error}</div>}
      {saveMsg && <div className="bg-green-50 border border-green-200 text-green-700 rounded p-3 text-sm">{saveMsg}</div>}

      {/* Queue */}
      {data.queue && data.queue.length > 1 && (
        <div className="bg-white rounded-lg border p-3">
          <div className="text-xs font-medium text-slate-500 mb-2">Next eligible prospects ({data.total_eligible})</div>
          <div className="flex gap-2 overflow-x-auto">
            {data.queue.slice(0,6).map((q: any) => (
              <div key={q.company_id} className="border rounded p-2 text-xs min-w-[160px]">
                <div className="font-medium">{q.company_name}</div>
                <div className="text-slate-500">{q.contact_name}</div>
                <div className="text-slate-400">{q.phone}</div>
                <div className="text-blue-600">Score {q.score}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Prospect & Safety */}
        <div className="space-y-3">
          <div className="bg-white rounded-lg border p-4">
            <h3 className="font-semibold text-slate-800 mb-2">Prospect & Safety</h3>
            <div className="space-y-1 text-sm">
              <div><span className="font-medium">Firm:</span> {p.firm.name}</div>
              <div><span className="font-medium">Website:</span> {p.firm.website || '—'}</div>
              <div><span className="font-medium">Location:</span> {p.firm.location || '—'}</div>
              <div><span className="font-medium">Employees:</span> {p.firm.employees ?? 'Not verified'} {p.confidence?.headcount && <span className="text-xs text-slate-400">({p.confidence.headcount})</span>}</div>
              <div><span className="font-medium">Practice areas:</span> {p.firm.practice_areas || '—'}</div>
              <div><span className="font-medium">Traffic light:</span> {p.firm.traffic_light}</div>
              <div><span className="font-medium">Qualification:</span> {p.firm.qualification_status}</div>
              <div><span className="font-medium">Restrictions:</span> {p.firm.calling_restrictions || 'None'}</div>
            </div>
            {p.contact && (
              <div className="border-t pt-2 mt-2 space-y-1 text-sm">
                <div><span className="font-medium">Contact:</span> {p.contact.name}</div>
                <div><span className="font-medium">Title:</span> {p.contact.title}</div>
                <div><span className="font-medium">Email:</span> {p.contact.email || '—'}</div>
                <div><span className="font-medium">Phone:</span> {p.phone} <span className="text-xs text-slate-400">({p.route_type})</span></div>
                <button onClick={() => copy(p.phone)} className="text-xs text-blue-600 hover:underline">Copy number</button>
              </div>
            )}
            <div className="border-t pt-2 mt-2 space-y-1 text-sm">
              <div><span className="font-medium">Lifetime attempts:</span> {p.previous_activity.lifetime_attempts} / 15</div>
              <div><span className="font-medium">Remaining:</span> {p.previous_activity.remaining_attempts}</div>
              <div><span className="font-medium">Latest call:</span> {p.previous_activity.latest_call_date || 'None'}</div>
              <div><span className="font-medium">Latest outcome:</span> {p.previous_activity.latest_outcome || 'None'}</div>
              <div><span className="font-medium">Agency:</span> {p.previous_activity.current_agency}</div>
              <div><span className="font-medium">Next action:</span> {p.previous_activity.current_next_action}</div>
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="font-medium text-sm">Clearance: {p.clearance?.eligible ? '✅ Cleared to call' : '⛔ Not cleared'}</div>
              {p.clearance?.reasons?.length > 0 && <div className="text-red-600 text-xs mt-1">{p.clearance.reasons.join('; ')}</div>}
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="font-medium text-xs text-slate-500 mb-1">Why selected</div>
              {p.why_selected?.map((w: string, i: number) => <div key={i} className="text-xs">• {w}</div>)}
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="font-medium text-xs text-slate-500 mb-1">Talking points</div>
              {p.talking_points?.map((t: string, i: number) => <div key={i} className="text-xs">• {t}</div>)}
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="font-medium text-xs text-slate-500 mb-1">Data gaps</div>
              {p.data_gaps?.map((g: string, i: number) => <div key={i} className="text-xs text-amber-600">• {g}</div>)}
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="font-medium text-xs text-slate-500 mb-1">Sources</div>
              {p.sources && Object.entries(p.sources).map(([k,v]: any) => <div key={k} className="text-xs">{k}: {v}</div>)}
            </div>
          </div>
          <div className="bg-white rounded-lg border p-4">
            <h3 className="font-semibold text-slate-800 mb-2">Clearance Status</h3>
            <div className={`text-sm font-medium ${p.can_start_session ? 'text-green-700' : 'text-red-700'}`}>
              {p.can_start_session ? 'Cleared to call' : (p.clearance?.reasons?.[0] || 'Not cleared')}
            </div>
            <button onClick={startSession} disabled={!p.can_start_session || !!sessionId} className="mt-2 bg-blue-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed">
              {sessionId ? 'Session active' : 'Start calling session'}
            </button>
            <p className="text-xs text-slate-500 mt-1">A session is not proof of a dial. Dial manually.</p>
          </div>

          {/* Live AI Coach */}
          <div className="bg-white rounded-lg border p-4">
            <h3 className="font-semibold text-slate-800 mb-2">Live AI Coach</h3>
            <button onClick={askCoach} disabled={coachLoading} className="bg-purple-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50">
              {coachLoading ? 'Thinking...' : 'Get coaching suggestion'}
            </button>
            {coachSuggestion && (
              <div className="mt-2 text-sm whitespace-pre-wrap bg-slate-50 rounded p-2">
                <div className="text-xs text-slate-400 mb-1">Source: {coachSource}</div>
                {coachSuggestion}
              </div>
            )}
          </div>
        </div>

        {/* Script */}
        <div className="bg-white rounded-lg border p-4">
          <h3 className="font-semibold text-slate-800 mb-2">Live Call Script</h3>
          {script?.opening && (
            <div className="bg-blue-50 rounded p-3 text-sm whitespace-pre-wrap mb-3">
              <div className="font-medium text-xs text-slate-500 mb-1">Opening</div>
              {script.opening}
            </div>
          )}
          {script?.relevance && (
            <div className="bg-indigo-50 rounded p-3 text-sm whitespace-pre-wrap mb-3">
              <div className="font-medium text-xs text-slate-500 mb-1">Relevance</div>
              {script.relevance}
            </div>
          )}
          {script?.stages?.map((s: any, i: number) => (
            <div key={i} className="mb-3 border-l-2 border-blue-200 pl-3">
              <div className="font-medium text-sm text-slate-700">{s.stage}</div>
              <div className="text-xs text-slate-500 mb-1">{s.title}</div>
              <div className="text-sm whitespace-pre-wrap">{s.body}</div>
            </div>
          ))}
          <div className="mt-3">
            <div className="font-medium text-xs text-slate-500 mb-1">Discovery branch</div>
            <div className="grid grid-cols-1 gap-2">
              {script?.discovery?.map((d: any, i: number) => (
                <div key={i} className="border rounded p-2">
                  <div className="font-medium text-xs">{d.stage}</div>
                  <ul className="text-xs list-disc list-inside">{d.questions?.map((q: string, j: number) => <li key={j}>{q}</li>)}</ul>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3">
            <div className="font-medium text-xs text-slate-500 mb-1">Voicemail script</div>
            <div className="text-xs bg-slate-50 rounded p-2 whitespace-pre-wrap">{script?.voicemail}</div>
          </div>
          <div className="mt-3">
            <div className="font-medium text-xs text-slate-500 mb-1">Gatekeeper script</div>
            <div className="text-xs bg-slate-50 rounded p-2 whitespace-pre-wrap">{script?.gatekeeper}</div>
          </div>
        </div>

        {/* Notes */}
        <div className="bg-white rounded-lg border p-4">
          <h3 className="font-semibold text-slate-800 mb-2">Live Notes (autosave)</h3>
          <div className="space-y-2">
            {['what_they_said', 'growth_priority', 'confirmed_problems', 'current_marketing', 'agency_arrangement', 'enquiry_quality', 'measurement', 'commercial_impact', 'objections', 'buying_signals', 'next_steps'].map(field => (
              <div key={field}>
                <label className="text-xs font-medium text-slate-600 capitalize">{field.replace(/_/g, ' ')}</label>
                <textarea value={notes[field] || ''} onChange={e => setNotes({ ...notes, [field]: e.target.value })} onBlur={saveNotes} className="w-full border rounded px-2 py-1 text-sm" rows={2} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Wrap-up */}
      <div className="bg-white rounded-lg border p-4 space-y-3">
        <h3 className="font-semibold text-slate-800">Call Outcome & Wrap-Up</h3>
        <p className="text-sm text-slate-600">Record the actual outcome after the call. A session is not proof of a dial.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label className="text-xs font-medium">Date</label><input type="date" value={wrapForm.date} onChange={e => setWrapForm({ ...wrapForm, date: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
          <div><label className="text-xs font-medium">Outcome</label>
            <select value={wrapForm.outcome} onChange={e => setWrapForm({ ...wrapForm, outcome: e.target.value })} className="w-full border rounded px-2 py-1 text-sm">
              <option value="">Select...</option>
              {['VM','LVM','NA','GK','Busy','WFH','Leave','Wrong POC','Email requested','Spoke','Not Interested','Meeting Booked'].map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div><label className="text-xs font-medium">Who answered</label><input value={wrapForm.who_answered} onChange={e => setWrapForm({ ...wrapForm, who_answered: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
          <div><label className="text-xs font-medium">Qualification</label><input value={wrapForm.qualification} onChange={e => setWrapForm({ ...wrapForm, qualification: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" placeholder="Qualified suspect / Meeting booked / etc." /></div>
          <div><label className="text-xs font-medium">Touch count after</label><input type="number" value={wrapForm.touch_count_after} onChange={e => setWrapForm({ ...wrapForm, touch_count_after: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
          <div><label className="text-xs font-medium">Follow-up date</label><input type="date" value={wrapForm.follow_up_date} onChange={e => setWrapForm({ ...wrapForm, follow_up_date: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
        </div>
        <div><label className="text-xs font-medium">Discussed</label><textarea value={wrapForm.discussed} onChange={e => setWrapForm({ ...wrapForm, discussed: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={3} /></div>
        <div><label className="text-xs font-medium">Growth priorities</label><textarea value={wrapForm.growth_priorities} onChange={e => setWrapForm({ ...wrapForm, growth_priorities: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={2} /></div>
        <div><label className="text-xs font-medium">Marketing situation</label><textarea value={wrapForm.marketing_situation} onChange={e => setWrapForm({ ...wrapForm, marketing_situation: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={2} /></div>
        <div><label className="text-xs font-medium">Buying signals</label><textarea value={wrapForm.buying_signals} onChange={e => setWrapForm({ ...wrapForm, buying_signals: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={2} /></div>
        <div><label className="text-xs font-medium">Objections</label><textarea value={wrapForm.objections} onChange={e => setWrapForm({ ...wrapForm, objections: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={2} /></div>
        <div><label className="text-xs font-medium">Next action</label><textarea value={wrapForm.next_action} onChange={e => setWrapForm({ ...wrapForm, next_action: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" rows={2} /></div>
        <div className="flex items-center gap-2"><input type="checkbox" checked={wrapForm.removal_request} onChange={e => setWrapForm({ ...wrapForm, removal_request: e.target.checked })} /><label className="text-xs">Removal request (suppress account)</label></div>
        <button onClick={submitOutcome} disabled={saving || !sessionId} className="bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50">{saving ? 'Saving...' : 'Save call outcome'}</button>
        {!sessionId && <p className="text-xs text-amber-600">Start a calling session first.</p>}
      </div>

      {/* Review scoring */}
      <div className="bg-white rounded-lg border p-4 space-y-3">
        <h3 className="font-semibold text-slate-800">Call Coaching & Review</h3>
        <p className="text-sm text-slate-600">Uses the 100-point framework. Scored only on evidence present.</p>
        <textarea value={reviewNotes} onChange={e => setReviewNotes(e.target.value)} className="w-full border rounded px-2 py-1 text-sm" rows={6} placeholder="Paste call notes or transcript here..." />
        <button onClick={runScore} className="bg-blue-600 text-white px-4 py-2 rounded text-sm">Score call</button>
        {score && (
          <div className="mt-2">
            <div className="text-lg font-bold">Total: {score.total} / {score.max}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2">
              {score.categories?.map((c: any, i: number) => (
                <div key={i} className="border rounded p-2 text-sm">
                  <div className="font-medium">{c.category}: {c.score}/{c.max}</div>
                  <div className="text-xs text-slate-500">{c.evidence}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-sm">
              <div className="font-medium">Improvements:</div>
              <ul className="list-disc list-inside text-xs">{score.improvements?.map((imp: string, i: number) => <li key={i}>{imp}</li>)}</ul>
            </div>
          </div>
        )}
        {sessionId && (
          <button onClick={async () => { try { await api('/api/calling/session/' + sessionId + '/review', { method: 'POST', body: JSON.stringify({ notes: reviewNotes }) }); setSaveMsg('Review saved.') } catch (e: any) { setError(e.message) } }} className="bg-slate-600 text-white px-4 py-2 rounded text-sm">Save review to session</button>
        )}
      </div>
    </div>
  )
}