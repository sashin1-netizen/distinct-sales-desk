import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useSearchParams } from 'react-router-dom'

type Tab = 'workbench' | 'script' | 'discovery' | 'objections' | 'gatekeeper' | 'voicemail' | 'cases' | 'wrapup' | 'coach' | 'practice'

const TABS: { id: Tab; label: string }[] = [
  { id: 'workbench', label: 'Call Workbench' },
  { id: 'script', label: 'Full Call Script' },
  { id: 'discovery', label: 'Discovery Questions' },
  { id: 'objections', label: 'Objection Playbook' },
  { id: 'gatekeeper', label: 'Gatekeeper Scripts' },
  { id: 'voicemail', label: 'Voicemail & After-Hours' },
  { id: 'cases', label: 'Case Study References' },
  { id: 'wrapup', label: 'Call Outcome & Wrap-Up' },
  { id: 'coach', label: 'Call Coaching & Review' },
  { id: 'practice', label: 'Practice & Rehearsal' },
]

export default function Calling() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>('workbench')
  const [firmId, setFirmId] = useState<number | null>(null)
  const [prep, setPrep] = useState<any>(null)
  const [scripts, setScripts] = useState<any[]>([])
  const [scriptId, setScriptId] = useState('standard')
  const [script, setScript] = useState<any>(null)
  const [objections, setObjections] = useState<any[]>([])
  const [gatekeeper, setGatekeeper] = useState<any[]>([])
  const [voicemail, setVoicemail] = useState<any[]>([])
  const [cases, setCases] = useState<any[]>([])
  const [branches, setBranches] = useState<any>({})
  const [offer, setOffer] = useState<any>(null)
  const [outcomes, setOutcomes] = useState<string[]>([])
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [notes, setNotes] = useState<any>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [practiceScenario, setPracticeScenario] = useState('General practice')
  const [practiceMsg, setPracticeMsg] = useState('')
  const [practiceHistory, setPracticeHistory] = useState<any[]>([])
  const [practiceReply, setPracticeReply] = useState('')
  const [reviewNotes, setReviewNotes] = useState('')
  const [coachSuggestion, setCoachSuggestion] = useState('')
  const [coachSource, setCoachSource] = useState('')
  const [coachLoading, setCoachLoading] = useState(false)
  const [wrapForm, setWrapForm] = useState<any>({ date: new Date().toISOString().slice(0,10), outcome: '', who_answered: '', discussed: '', objections: '', growth_priorities: '', marketing_situation: '', buying_signals: '', qualification: '', next_action: '', follow_up_date: '', touch_count_after: '', objection_type: '' })
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')
  const [teleprompter, setTeleprompter] = useState(false)

  useEffect(() => {
    const id = params.get('firmId') || params.get('id')
    if (id) setFirmId(Number(id))
  }, [params])

  useEffect(() => {
    (async () => {
      try {
        const [sc, ob, gk, vm, cs, br, of, oc] = await Promise.all([
          api('/api/calling/scripts'), api('/api/calling/objections'), api('/api/calling/gatekeeper'),
          api('/api/calling/voicemail'), api('/api/calling/case-studies'), api('/api/calling/branches'),
          api('/api/calling/offer'), api('/api/calling/outcomes'),
        ])
        setScripts(sc || []); setObjections(ob || []); setGatekeeper(gk || []); setVoicemail(vm || [])
        setCases(cs || []); setBranches(br || {}); setOffer(of || null); setOutcomes(oc || [])
      } catch (e: any) { setError(e.message) }
    })()
  }, [])

  useEffect(() => {
    if (!firmId) return
    (async () => {
      setLoading(true); setError('')
      try { const p = await api('/api/calling/prepare/' + firmId); setPrep(p) } catch (e: any) { setError(e.message) }
      finally { setLoading(false) }
    })()
  }, [firmId])

  useEffect(() => {
    if (!scriptId) return
    (async () => { try { const s = await api('/api/calling/scripts/' + scriptId); setScript(s) } catch {} })()
  }, [scriptId])

  const startSession = async () => {
    if (!firmId || !prep?.can_start_session) return
    try {
      const r = await api('/api/calling/session/start', { method: 'POST', body: JSON.stringify({ company_id: firmId, contact_id: prep.contact?.id, mode: 'live' }) })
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
      const r = await api('/api/calling/session/' + sessionId + '/outcome', { method: 'POST', body: JSON.stringify({ ...wrapForm, contact_id: prep?.contact?.id, touch_count_after: wrapForm.touch_count_after ? Number(wrapForm.touch_count_after) : undefined }) })
      setSaveMsg('Call outcome saved. Call log ID: ' + r.call_log_id)
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  const sendPractice = async () => {
    if (!practiceMsg.trim()) return
    const newHistory = [...practiceHistory, { role: 'user', content: practiceMsg }]
    setPracticeHistory(newHistory)
    setPracticeMsg('')
    try {
      const r = await api('/api/calling/practice/roleplay', { method: 'POST', body: JSON.stringify({ scenario: practiceScenario, message: practiceMsg, history: practiceHistory }) })
      setPracticeReply(r.reply || '')
      setPracticeHistory([...newHistory, { role: 'assistant', content: r.reply || '' }])
    } catch (e: any) { setError(e.message) }
  }

  const copy = (t: string) => { try { navigator.clipboard.writeText(t) } catch {} }

  if (teleprompter) {
    return (
      <div className="fixed inset-0 bg-slate-900 text-white z-50 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-slate-400">TELEPROMPTER — {prep?.firm?.name || 'No firm loaded'}</div>
            <button onClick={() => setTeleprompter(false)} className="bg-slate-700 px-3 py-1 rounded text-sm">Exit</button>
          </div>
          <div className="mb-2 text-xs text-amber-400">Clearance: {prep?.can_start_session ? 'Cleared' : 'Not cleared'} | Attempts: {prep?.previous_activity?.lifetime_attempts ?? 0}/15</div>
          {script?.opening && <div className="text-2xl leading-relaxed whitespace-pre-wrap mb-6">{script.opening}</div>}
          {script?.stages?.map((s: any, i: number) => (
            <div key={i} className="mb-4 border-l-4 border-blue-500 pl-4">
              <div className="text-lg font-bold text-blue-400">{s.stage}</div>
              <div className="text-base whitespace-pre-wrap text-slate-200">{s.body}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold text-slate-800">Calling</h2>
        <div className="flex items-center gap-2">
          <input type="number" placeholder="Firm ID" value={firmId || ''} onChange={e => setFirmId(e.target.value ? Number(e.target.value) : null)} className="border rounded px-2 py-1 text-sm w-24" />
          <button onClick={() => setTeleprompter(true)} className="bg-slate-800 text-white px-3 py-1.5 rounded text-sm">Teleprompter</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b pb-2">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-1.5 text-sm rounded-t ${tab === t.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{t.label}</button>
        ))}
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded p-3 text-sm">{error}</div>}
      {saveMsg && <div className="bg-green-50 border border-green-200 text-green-700 rounded p-3 text-sm">{saveMsg}</div>}

      {/* WORKBENCH */}
      {tab === 'workbench' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-3">
            <div className="bg-white rounded-lg border p-4">
              <h3 className="font-semibold text-slate-800 mb-2">Prospect & Safety</h3>
              {!prep ? <p className="text-sm text-slate-500">{loading ? 'Loading...' : 'Enter a firm ID above.'}</p> : (
                <div className="space-y-2 text-sm">
                  <div><span className="font-medium">Firm:</span> {prep.firm.name}</div>
                  <div><span className="font-medium">Website:</span> {prep.firm.website || '—'}</div>
                  <div><span className="font-medium">Location:</span> {prep.firm.location || '—'}</div>
                  <div><span className="font-medium">Employees:</span> {prep.firm.employees ?? 'Not verified'}</div>
                  <div><span className="font-medium">Practice areas:</span> {prep.firm.practice_areas || '—'}</div>
                  <div><span className="font-medium">Traffic light:</span> {prep.firm.traffic_light}</div>
                  <div><span className="font-medium">Qualification:</span> {prep.firm.qualification_status}</div>
                  <div><span className="font-medium">Restrictions:</span> {prep.firm.calling_restrictions || 'None'}</div>
                  {prep.contact && (
                    <div className="border-t pt-2 mt-2">
                      <div><span className="font-medium">Contact:</span> {prep.contact.name}</div>
                      <div><span className="font-medium">Title:</span> {prep.contact.title}</div>
                      <div><span className="font-medium">Email:</span> {prep.contact.email || '—'}</div>
                      <div><span className="font-medium">Phone:</span> {prep.contact.phone_direct || prep.contact.phone_main || '—'}</div>
                      <button onClick={() => copy(prep.contact.phone_direct || prep.contact.phone_main || '')} className="text-xs text-blue-600 hover:underline">Copy number</button>
                    </div>
                  )}
                  <div className="border-t pt-2 mt-2">
                    <div><span className="font-medium">Lifetime attempts:</span> {prep.previous_activity.lifetime_attempts} / 15</div>
                    <div><span className="font-medium">Remaining:</span> {prep.previous_activity.remaining_attempts}</div>
                    <div><span className="font-medium">Latest call:</span> {prep.previous_activity.latest_call_date || 'None'}</div>
                    <div><span className="font-medium">Latest outcome:</span> {prep.previous_activity.latest_outcome || 'None'}</div>
                    <div><span className="font-medium">Last priority:</span> {prep.previous_activity.last_confirmed_priority || 'None'}</div>
                    <div><span className="font-medium">Agency:</span> {prep.previous_activity.current_agency}</div>
                    <div><span className="font-medium">Next action:</span> {prep.previous_activity.current_next_action}</div>
                  </div>
                  <div className="border-t pt-2 mt-2">
                    <div className="font-medium">Clearance: {prep.clearance.eligible ? '✅ Cleared to call' : '⛔ Not cleared'}</div>
                    {prep.clearance.reasons?.length > 0 && <div className="text-red-600 text-xs mt-1">{prep.clearance.reasons.join('; ')}</div>}
                    {prep.clearance.rules_applied?.length > 0 && <div className="text-xs text-slate-500 mt-1">Rules: {prep.clearance.rules_applied.join(', ')}</div>}
                  </div>
                  <div className="border-t pt-2 mt-2">
                    <div className="font-medium text-xs text-slate-500 mb-1">Talking points</div>
                    {prep.talking_points.map((t: string, i: number) => <div key={i} className="text-xs">• {t}</div>)}
                  </div>
                </div>
              )}
            </div>
            <div className="bg-white rounded-lg border p-4">
              <h3 className="font-semibold text-slate-800 mb-2">Live AI Coach</h3>
              <button onClick={async () => {
                setCoachLoading(true)
                try {
                  const r = await api('/api/calling/coach', { method: 'POST', body: JSON.stringify({ firm_id: firmId, stage: 'discovery', notes, question: 'What should I say or ask next?' }) })
                  setCoachSuggestion(r.suggestion || '')
                  setCoachSource(r.source || '')
                } catch (e: any) { setError(e.message) } finally { setCoachLoading(false) }
              }} disabled={coachLoading} className="bg-purple-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50">
                {coachLoading ? 'Thinking...' : 'Get coaching suggestion'}
              </button>
              {coachSuggestion && (
                <div className="mt-2 text-sm whitespace-pre-wrap bg-slate-50 rounded p-2">
                  <div className="text-xs text-slate-400 mb-1">Source: {coachSource}</div>
                  {coachSuggestion}
                </div>
              )}
            </div>
            <div className="bg-white rounded-lg border p-4">
              <h3 className="font-semibold text-slate-800 mb-2">Clearance Status</h3>
              {prep ? (
                <div className={`text-sm font-medium ${prep.can_start_session ? 'text-green-700' : 'text-red-700'}`}>
                  {prep.can_start_session ? 'Cleared to call' : (prep.clearance.reasons?.[0] || 'Not cleared')}
                </div>
              ) : <p className="text-sm text-slate-500">Load a firm first.</p>}
              <button onClick={startSession} disabled={!prep?.can_start_session || !!sessionId} className="mt-2 bg-blue-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                {sessionId ? 'Session active' : 'Start calling session'}
              </button>
              <p className="text-xs text-slate-500 mt-1">A session is not proof of a dial. Dial manually.</p>
            </div>
          </div>

          <div className="bg-white rounded-lg border p-4">
            <h3 className="font-semibold text-slate-800 mb-2">Live Call Script</h3>
            <div className="mb-2">
              <select value={scriptId} onChange={e => setScriptId(e.target.value)} className="border rounded px-2 py-1 text-sm">
                {scripts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            {script?.opening && (
              <div className="bg-slate-50 rounded p-3 text-sm whitespace-pre-wrap mb-3">
                <div className="font-medium text-xs text-slate-500 mb-1">Opening</div>
                {prep?.firm?.growth_signals ? script.opening : (script.opening_no_signal || script.opening)}
              </div>
            )}
            {script?.stages && script.stages.map((st: any, i: number) => (
              <div key={i} className="mb-3 border-l-2 border-blue-200 pl-3">
                <div className="font-medium text-sm text-slate-700">{st.stage}</div>
                <div className="text-xs text-slate-500 mb-1">{st.title}</div>
                <div className="text-sm whitespace-pre-wrap">{st.body}</div>
              </div>
            ))}
            <div className="mt-3">
              <div className="font-medium text-xs text-slate-500 mb-1">Discovery branch</div>
              <select className="border rounded px-2 py-1 text-sm w-full" onChange={e => {}}>
                <option value="">Select branch...</option>
                {Object.keys(branches).map(k => <option key={k} value={k}>{branches[k].name}</option>)}
              </select>
            </div>
          </div>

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
      )}

      {/* SCRIPT */}
      {tab === 'script' && (
        <div className="bg-white rounded-lg border p-4 space-y-4">
          <h3 className="font-semibold text-slate-800">Full Call Script</h3>
          <p className="text-sm text-slate-600">The script is a guide, not a robotic speech. Sound natural. The first 15 seconds matter.</p>
          <div className="flex gap-2 flex-wrap">
            {scripts.map(s => <button key={s.id} onClick={() => setScriptId(s.id)} className={`px-3 py-1.5 text-sm rounded ${scriptId === s.id ? 'bg-blue-600 text-white' : 'bg-slate-100'}`}>{s.name}</button>)}
          </div>
          {script && (
            <div className="space-y-3">
              {script.opening && (
                <div className="bg-blue-50 rounded p-4">
                  <div className="font-medium text-sm mb-1">Opening (with signal)</div>
                  <div className="text-sm whitespace-pre-wrap">{script.opening}</div>
                </div>
              )}
              {script.opening_no_signal && (
                <div className="bg-amber-50 rounded p-4">
                  <div className="font-medium text-sm mb-1">Opening (no signal)</div>
                  <div className="text-sm whitespace-pre-wrap">{script.opening_no_signal}</div>
                </div>
              )}
              {script.intro && <div className="bg-slate-50 rounded p-4 text-sm whitespace-pre-wrap">{script.intro}</div>}
              {script.stages?.map((st: any, i: number) => (
                <div key={i} className="border-l-4 border-blue-300 pl-4">
                  <div className="font-semibold text-slate-800">{st.stage}</div>
                  <div className="text-xs text-slate-500 mb-1">{st.title}</div>
                  <div className="text-sm whitespace-pre-wrap">{st.body}</div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4">
            <h4 className="font-medium text-sm mb-2">Discovery Branches</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.entries(branches).map(([k, v]: any) => (
                <div key={k} className="border rounded p-3">
                  <div className="font-medium text-sm">{v.name}</div>
                  {v.intro && <div className="text-sm text-slate-600 mt-1">{v.intro}</div>}
                  <ul className="text-sm mt-1 list-disc list-inside">{v.questions?.map((q: string, i: number) => <li key={i}>{q}</li>)}</ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DISCOVERY */}
      {tab === 'discovery' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Discovery Questions</h3>
          <p className="text-sm text-slate-600">Broad → Open → Explore → Confirm → Next topic or close. Ask, Listen, Repeat, Ask. Do not ask every question — select the most relevant.</p>
          {[
            { title: 'Stage 2 — Growth priorities', qs: ['Which practice areas or types of work are you most focused on growing at the moment?', 'Could you describe how you are approaching growth across the firm at the moment?', 'What is making that a priority over the other areas?', 'How is that going so far?', 'What has been working well?', 'What are you hoping to achieve over the next six to twelve months?'] },
            { title: 'Stage 3 — Current position', qs: ['How is marketing currently supporting those growth priorities?', 'Which channels are bringing in most of the interest?', 'How are the website, search and other marketing activity contributing?', 'What is happening between someone first finding the firm and making an enquiry?'] },
            { title: 'Stage 4 — Enquiry quality', qs: ['How are you finding the quality of those enquiries?', 'Are they generally the type of work the partners want more of?', 'Can you see which enquiries turn into actual instructed matters?', 'How are you measuring the return on your marketing investment?', 'Where do you feel you have the strongest visibility, and where is it less clear?'] },
            { title: 'Stage 5 — Explore the gap', qs: ['What has been the main thing holding that back?', 'What have you already tried?', 'How has that worked?', 'What does that make more difficult for the team?', 'What is the commercial impact?', 'What would you ideally like to improve?'] },
            { title: 'Stage 6 — Repeat and confirm', qs: ['So, just to make sure I have understood, you are looking to grow [their priority], and at the moment [their confirmed situation] is making that more difficult. Have I got that right?'] },
            { title: 'Stage 7 — Share one observation', qs: ['Would it be alright if I shared one thing that stood out from our experience working with legal firms?'] },
          ].map((s, i) => (
            <div key={i} className="border rounded p-3">
              <div className="font-medium text-sm mb-1">{s.title}</div>
              <ul className="text-sm list-disc list-inside space-y-1">{s.qs.map((q, j) => <li key={j}>{q}</li>)}</ul>
            </div>
          ))}
        </div>
      )}

      {/* OBJECTIONS */}
      {tab === 'objections' && (
        <div className="space-y-3">
          <h3 className="font-semibold text-slate-800">Objection Playbook</h3>
          {objections.map((o: any, i: number) => (
            <div key={i} className="bg-white rounded-lg border p-4">
              <div className="font-semibold text-slate-800 mb-1">{o.type}</div>
              <div className="text-sm mb-2"><span className="font-medium">Acknowledge:</span> {o.acknowledge}</div>
              {o.questions?.length > 0 && <div className="text-sm mb-2"><span className="font-medium">Diagnostic question:</span> {o.questions[0]}</div>}
              {o.questions?.length > 1 && <ul className="text-sm list-disc list-inside mb-2">{o.questions.slice(1).map((q: string, j: number) => <li key={j}>{q}</li>)}</ul>}
              <div className="text-sm mb-1"><span className="font-medium">Next step:</span> {o.next_step}</div>
              <div className="text-sm text-red-600"><span className="font-medium">Stop condition:</span> {o.stop}</div>
            </div>
          ))}
        </div>
      )}

      {/* GATEKEEPER */}
      {tab === 'gatekeeper' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Gatekeeper Scripts</h3>
          <p className="text-sm text-slate-600">Keep wording concise, confident, respectful and honest. Never mislead reception.</p>
          {gatekeeper.map((g: any, i: number) => (
            <div key={i} className="border rounded p-3">
              <div className="font-medium text-sm mb-1">{g.title}</div>
              <div className="text-sm whitespace-pre-wrap">{g.text}</div>
              <button onClick={() => copy(g.text)} className="text-xs text-blue-600 hover:underline mt-1">Copy</button>
            </div>
          ))}
        </div>
      )}

      {/* VOICEMAIL */}
      {tab === 'voicemail' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Voicemail & After-Hours</h3>
          <p className="text-sm text-slate-600">Keep voicemails short. Do not give the entire pitch. Distinguish VM (no message) from LVM (message left).</p>
          {voicemail.map((v: any) => (
            <div key={v.id} className="border rounded p-3">
              <div className="font-medium text-sm mb-1">Option {v.id} — {v.name}</div>
              <div className="text-sm whitespace-pre-wrap">{v.text}</div>
              <button onClick={() => copy(v.text)} className="text-xs text-blue-600 hover:underline mt-1">Copy</button>
            </div>
          ))}
          <div className="border-t pt-3 mt-3">
            <h4 className="font-medium text-sm mb-1">After-Hours Guidance</h4>
            <ul className="text-sm list-disc list-inside space-y-1">
              <li>Check current clearance before calling.</li>
              <li>Check the specific route permitted time.</li>
              <li>Verify the relevant office is actually staffed if using a shared office route.</li>
              <li>Prefer a verified employer-published personal fixed number where available.</li>
              <li>Never use mobile numbers.</li>
              <li>Never assume a switchboard is staffed after normal office hours.</li>
            </ul>
            <div className="bg-slate-50 rounded p-3 mt-2 text-sm whitespace-pre-wrap">Hi [Name], it is Sashin from Distinct Strategies. We work exclusively with law firms. I wanted to ask you a quick question about [verified growth signal] and how the firm marketing is supporting the areas you are looking to grow.</div>
          </div>
        </div>
      )}

      {/* CASES */}
      {tab === 'cases' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Case Study References</h3>
          <p className="text-sm text-slate-600">Use one relevant story when it helps. Never name clients. Never merge figures from two examples. Never confuse CPC and CPL. Traffic growth is not revenue growth.</p>
          {cases.map((c: any) => (
            <div key={c.id} className="border rounded p-3">
              <div className="font-medium text-sm">{c.practice_area}</div>
              <div className="text-xs text-slate-500">Problem: {c.problem}</div>
              <div className="text-sm mt-1">{c.result}</div>
              {c.note && <div className="text-xs text-amber-600 mt-1">Note: {c.note}</div>}
            </div>
          ))}
          {offer && (
            <div className="border-t pt-3 mt-3">
              <h4 className="font-medium text-sm mb-1">Seven Revenue Opportunities Offer</h4>
              <div className="text-sm whitespace-pre-wrap bg-blue-50 rounded p-3">{offer.wording}</div>
              <div className="text-xs text-slate-500 mt-1">{offer.note}</div>
              <div className="text-sm mt-2"><span className="font-medium">Close:</span> {offer.close}</div>
            </div>
          )}
        </div>
      )}

      {/* WRAPUP */}
      {tab === 'wrapup' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Call Outcome & Wrap-Up</h3>
          <p className="text-sm text-slate-600">Record the actual outcome after the call. A session is not proof of a dial. Only an operator-confirmed actual call outcome creates a call-log event.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label className="text-xs font-medium">Date</label><input type="date" value={wrapForm.date} onChange={e => setWrapForm({ ...wrapForm, date: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" /></div>
            <div><label className="text-xs font-medium">Outcome</label>
              <select value={wrapForm.outcome} onChange={e => setWrapForm({ ...wrapForm, outcome: e.target.value })} className="w-full border rounded px-2 py-1 text-sm">
                <option value="">Select...</option>
                {outcomes.map(o => <option key={o} value={o}>{o}</option>)}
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
          <button onClick={submitOutcome} disabled={saving || !sessionId} className="bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50">{saving ? 'Saving...' : 'Save call outcome'}</button>
          {!sessionId && <p className="text-xs text-amber-600">Start a calling session first (Workbench tab).</p>}
        </div>
      )}

      {/* COACH */}
      {tab === 'coach' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Call Coaching & Review</h3>
          <p className="text-sm text-slate-600">Uses the existing 100-point framework: Permission 10, Relevance 15, Discovery 20, Ask-Listen-Repeat-Ask 15, Pain/impact 15, Objection discovery 10, Positioning 5, Close 10.</p>
          <div><label className="text-xs font-medium">Review notes / transcript</label><textarea value={reviewNotes} onChange={e => setReviewNotes(e.target.value)} className="w-full border rounded px-2 py-1 text-sm" rows={6} placeholder="Paste call notes or transcript here..." /></div>
          <button onClick={async () => {
            if (!sessionId) { setError('Start a session first'); return }
            try { await api('/api/calling/session/' + sessionId + '/review', { method: 'POST', body: JSON.stringify({ notes: reviewNotes }) }); setSaveMsg('Review saved.') } catch (e: any) { setError(e.message) }
          }} className="bg-blue-600 text-white px-4 py-2 rounded text-sm" disabled={!sessionId}>Save review</button>
        </div>
      )}

      {/* PRACTICE */}
      {tab === 'practice' && (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <h3 className="font-semibold text-slate-800">Practice & Rehearsal</h3>
          <p className="text-sm text-slate-600">Practice mode does not create CRM activity or count towards daily calls.</p>
          <div><label className="text-xs font-medium">Scenario</label>
            <select value={practiceScenario} onChange={e => setPracticeScenario(e.target.value)} className="w-full border rounded px-2 py-1 text-sm">
              {['General practice', 'Strong existing agency', 'In-house marketing team', 'Referral-led business', 'High-volume low-quality enquiries', 'Partner approval required', 'Genuine rejection', 'Unclear growth priorities', 'Well-established in-house team', 'Short answers'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="border rounded p-3 h-64 overflow-y-auto bg-slate-50 text-sm space-y-2">
            {practiceHistory.map((m, i) => <div key={i} className={`p-2 rounded ${m.role === 'user' ? 'bg-blue-100 ml-8' : 'bg-white mr-8'}`}>{m.role === 'user' ? 'You: ' : 'Prospect: '}{m.content}</div>)}
            {practiceReply && <div className="p-2 rounded bg-white mr-8">Prospect: {practiceReply}</div>}
          </div>
          <div className="flex gap-2">
            <input value={practiceMsg} onChange={e => setPracticeMsg(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') sendPractice() }} className="flex-1 border rounded px-2 py-1 text-sm" placeholder="Your message..." />
            <button onClick={sendPractice} className="bg-blue-600 text-white px-4 py-1.5 rounded text-sm">Send</button>
          </div>
          <button onClick={() => { setPracticeHistory([]); setPracticeReply('') }} className="text-xs text-slate-500 hover:underline">Reset conversation</button>
        </div>
      )}
    </div>
  )
}
