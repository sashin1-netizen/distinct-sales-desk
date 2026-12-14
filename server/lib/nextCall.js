import { db } from '../db.js'
import { checkClearance, explainEligibility } from './clearance.js'
import { getSystemPrompt } from './businessKnowledge.js'

const MANCHESTER_EXCLUDED = true

function isManchester(c) {
  return (c.location || '').toLowerCase().includes('manchester')
}

function hasVerifiedGrowthSignal(c, signals) {
  const sigs = signals.filter(s => s.verified === 1)
  return sigs.length > 0 ? sigs : null
}

function territoryPriority(loc) {
  const l = (loc || '').toLowerCase()
  if (l.includes('london')) return 5
  if (l.includes('south east') || l.includes('surrey') || l.includes('kent') || l.includes('essex') || l.includes('herts')) return 4
  if (l.includes('scotland') || l.includes('northern') || l.includes('north')) return 2
  return 3
}

function rankProspect(c, contacts, primary, calls, signals, followups) {
  let score = 0
  const why = []
  const confidence = { verified: 0, partial: 0, unverified: 0 }

  // Agreed callback due
  const dueCallbacks = followups.filter(f => f.status === 'Open' && f.agreed_date && f.agreed_date <= new Date().toISOString().slice(0, 10))
  if (dueCallbacks.length > 0) { score += 8; why.push('Agreed callback due') }

  // Existing buyer engagement
  const lastOutcome = (c.last_outcome || '').toLowerCase()
  if (lastOutcome.includes('interest') || lastOutcome.includes('callback') || lastOutcome.includes('meeting') || lastOutcome.includes('spoke')) {
    score += 4; why.push('Previous genuine engagement')
  }

  // Verified growth trigger
  const verifiedSigs = hasVerifiedGrowthSignal(c, signals)
  if (verifiedSigs) { score += 5; why.push(`Verified growth signal: ${verifiedSigs.map(s => s.description).join('; ')}`) }
  else if (c.growth_signals || c.recruitment_signals) { score += 2; why.push('Growth/recruitment signal recorded (unverified)') }

  // Commercial relevance
  if (c.traffic_light === 'Green') { score += 4; why.push('Green: clear opportunity') }
  if (c.traffic_light === 'Amber') { score += 2; why.push('Amber: potential opportunity') }

  // Contact quality
  if (primary) { score += 2; why.push(`Verified decision-maker: ${primary.name} (${primary.title})`) }

  // Contact route quality
  const phone = primary ? (primary.phone_direct || primary.phone_main) : null
  if (primary && primary.phone_direct) { score += 3; why.push('Verified direct fixed line (DDI)') }
  else if (primary && primary.phone_main) { score += 1; why.push('Verified shared office route') }

  // Research confidence
  if (c.last_verified) { score += 2; why.push('Firm data verified') }
  if (c.employees_evidence) { score += 1; why.push('Headcount evidence on file') }

  // Prospect history
  if ((c.touch_count || 0) > 0 && (c.touch_count || 0) < 15) { score += 1; why.push('Existing contact history') }
  if (c.touch_count === 0) { score += 1; why.push('Fresh prospect — no prior attempts') }

  // Territory priority
  const tp = territoryPriority(c.location)
  score += tp; why.push(`Territory priority: ${c.location || 'unknown'} (${tp})`)

  // Recency: appropriate time since previous contact
  const recentCalls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC LIMIT 1').all(c.id)
  if (recentCalls.length > 0) {
    const lastDate = recentCalls[0].date
    const daysSince = Math.floor((Date.now() - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24))
    if (daysSince >= 7 && daysSince <= 30) { score += 2; why.push(`Appropriate recency: ${daysSince} days since last contact`) }
    else if (daysSince > 30) { score += 1; why.push(`Long gap: ${daysSince} days since last contact`) }
  }

  // Open follow-ups
  const openFu = db.prepare("SELECT COUNT(*) c FROM follow_ups WHERE company_id=? AND status='Open'").get(c.id).c
  if (openFu > 0) { score += 2; why.push('Open follow-up scheduled') }

  // Previous recoverable objection
  const recoverable = ['agency','in-house','in house','no budget','website','referral','too busy'].some(k => lastOutcome.includes(k))
  if (recoverable) { score += 2; why.push('Recoverable previous objection') }

  // Buying signals count
  if (signals.length > 0) { score += Math.min(2, signals.length); why.push(`${signals.length} buying signal(s) recorded`) }

  return { score, why }
}

export function findNextCall(skipIds = []) {
  const skipSet = new Set((skipIds || []).map(Number))
  const companies = db.prepare('SELECT * FROM companies').all()
  const candidates = []

  for (const c of companies) {
    if (skipSet.has(c.id)) continue
    if (MANCHESTER_EXCLUDED && isManchester(c)) continue

    const clearance = checkClearance(c.id)
    if (!clearance.eligible) continue

    const contacts = db.prepare('SELECT * FROM contacts WHERE company_id=?').all(c.id)
    const primary = clearance.contact || contacts.find(x => x.is_primary) || contacts[0] || null
    if (!primary) continue

    const phone = primary.phone_direct || primary.phone_main
    if (!phone) continue

    // mobile check (clearance already, but double-check)
    const clean = phone.replace(/\s/g, '')
    if (clean.startsWith('07') || clean.startsWith('+447')) continue

    const calls = db.prepare('SELECT * FROM call_logs WHERE company_id=? ORDER BY date DESC').all(c.id)
    const signals = db.prepare('SELECT * FROM buying_signals WHERE company_id=?').all(c.id)
    const followups = db.prepare("SELECT * FROM follow_ups WHERE company_id=? AND status='Open'").all(c.id)

    const { score, why } = rankProspect(c, contacts, primary, calls, signals, followups)

    candidates.push({
      company: c,
      contact: primary,
      all_contacts: contacts,
      phone,
      route_type: primary.phone_direct ? 'personal DDI' : 'shared office',
      score,
      why_recommended: why,
      clearance,
      calls,
      signals,
      followups,
      objections: db.prepare('SELECT * FROM objections WHERE company_id=?').all(c.id),
    })
  }

  if (candidates.length === 0) {
    return { found: false, reason: 'NO CALL-READY PROSPECTS AVAILABLE', candidates: [], blockers: buildBlockerSummary(companies) }
  }

  candidates.sort((a, b) => b.score - a.score)
  const selected = candidates[0]
  const queue = candidates.slice(0, 10).map(c => ({
    company_id: c.company.id,
    company_name: c.company.name,
    contact_name: c.contact.name,
    contact_title: c.contact.title,
    phone: c.phone,
    route_type: c.route_type,
    score: c.score,
    reason: c.why_recommended.slice(0, 3).join('; '),
    clearance: 'Cleared',
  }))

  const prep = buildPreparation(selected)

  return {
    found: true,
    selected: {
      company_id: selected.company.id,
      company_name: selected.company.name,
    },
    preparation: prep,
    queue,
    total_eligible: candidates.length,
    total_companies: companies.length,
  }
}

function buildBlockerSummary(companies) {
  const blockers = {
    missing_headcount: 0,
    missing_contact: 0,
    missing_phone: 0,
    attempt_cap: 0,
    same_day: 0,
    restricted: 0,
    research_required: 0,
    manchester: 0,
  }
  for (const c of companies) {
    if ((c.location || '').toLowerCase().includes('manchester')) { blockers.manchester++; continue }
    const cl = checkClearance(c.id)
    if (cl.eligible) continue
    for (const r of cl.reasons) {
      const rl = r.toLowerCase()
      if (rl.includes('headcount')) blockers.missing_headcount++
      else if (rl.includes('marketing/bd contact') || rl.includes('contact title')) blockers.missing_contact++
      else if (rl.includes('phone') || rl.includes('mobile')) blockers.missing_phone++
      else if (rl.includes('touch count') || rl.includes('cap')) blockers.attempt_cap++
      else if (rl.includes('today') || rl.includes('same-day')) blockers.same_day++
      else if (rl.includes('restriction') || rl.includes('not interested') || rl.includes('disqualified')) blockers.restricted++
      else blockers.research_required++
    }
  }
  return blockers
}

function buildPreparation(sel) {
  const c = sel.company
  const primary = sel.contact
  const contacts = sel.all_contacts
  const calls = sel.calls
  const signals = sel.signals
  const followups = sel.followups
  const objections = sel.objections
  const lastCall = calls[0] || null

  // verified growth signals with source/date
  const verifiedSignals = signals.filter(s => s.verified === 1).map(s => ({
    type: s.signal_type,
    description: s.description,
    evidence_url: s.evidence_url,
    observed_date: s.observed_date,
    verified: true,
  }))
  const hypothesisSignals = signals.filter(s => s.hypothesis === 1).map(s => ({
    type: s.signal_type,
    description: s.description,
    evidence_url: s.evidence_url,
    observed_date: s.observed_date,
    verified: false,
    note: 'Hypothesis only — not verified',
  }))

  // personalised opening
  const firstName = (primary.name || '').split(' ')[0]
  const signalText = verifiedSignals.length > 0 ? verifiedSignals[0].description : null
  const opening = signalText
    ? `Hi ${firstName}, it's Sashin from Distinct Strategies. We work exclusively with law firms. I'll only take a few minutes of your time.\n\nWe help law firms attract the right people, turn that interest into suitable enquiries, and convert those enquiries into instructed cases and revenue.\n\nI noticed ${signalText}, and I wanted to understand how you're approaching growth at ${c.name} at the moment.`
    : `Hi ${firstName}, it's Sashin from Distinct Strategies. We work exclusively with law firms. I'll only take a few minutes of your time.\n\nWe help law firms attract the right people, turn that interest into suitable enquiries, and convert those enquiries into instructed cases and revenue.\n\nI've been speaking with law firms about how they're approaching growth, particularly attracting the right enquiries and making sure more of those enquiries turn into instructed cases. I wanted to understand what that looks like at ${c.name} at the moment.`

  // tailored relevance sentence
  let relevance = ''
  if (verifiedSignals.length > 0) {
    const s = verifiedSignals[0]
    const desc = (s.description || '').toLowerCase()
    if (desc.includes('marketing') || desc.includes('hire') || desc.includes('appointment')) relevance = `With the recent marketing change at ${c.name}, I wanted to understand your priorities for growth and how you're approaching new business.`
    else if (desc.includes('office') || desc.includes('expansion')) relevance = `With the expansion at ${c.name}, I wanted to understand how you intend to generate demand in the new location.`
    else if (desc.includes('practice') || desc.includes('launch')) relevance = `With the new practice area at ${c.name}, I wanted to understand your acquisition priorities for that service.`
    else relevance = `Given the recent developments at ${c.name}, I wanted to understand how growth is being approached at the moment.`
  }

  // talking points
  const talkingPoints = [
    c.growth_signals ? 'Growth signal: ' + c.growth_signals : 'Ask about 2027 growth priorities.',
    c.existing_agency ? 'Agency situation: ' + c.existing_agency : 'Explore how they attract clients today.',
    c.website_info ? 'Website: ' + c.website_info : 'Explore website and enquiry process.',
    c.recruitment_signals ? 'Recruitment: ' + c.recruitment_signals : null,
  ].filter(Boolean)

  // discovery questions (dynamic stages)
  const discovery = [
    { stage: 'Stage 1 — Growth priorities', questions: ['What are the main growth priorities for the firm over the next 6 to 12 months?', 'Where is the firm most focused on growing at the moment?'] },
    { stage: 'Stage 2 — Current acquisition', questions: ['How are you currently attracting those prospective clients?', 'Which channels are contributing the most?', 'How does that work alongside referrals and existing relationships?', 'Are you managing that internally or working with external specialists?'] },
    { stage: 'Stage 3 — Enquiry volume and quality', questions: ['Are you getting the volume of enquiries you would ideally like?', 'How suitable are those enquiries for the work you are looking to attract?', 'How often are those enquiries turning into consultations or quoted work?', 'Where does the process tend to become difficult?'] },
    { stage: 'Stage 4 — Conversion journey', questions: ['Once someone makes an enquiry, what happens next?', 'How do you monitor the journey from first contact through to an instructed case?', 'Do you have visibility of where prospective clients drop away?', 'How do you assess which marketing activities are producing commercially valuable enquiries?'] },
    { stage: 'Stage 5 — Measurement and commercial impact', questions: ['How are you measuring the return from your current marketing activity?', 'Can you distinguish between enquiry volume and the enquiries that actually become cases?', 'Are there any areas where you would like better visibility?'] },
    { stage: 'Stage 6 — Existing support', questions: ['Who currently manages that?', 'What are they doing particularly well?', 'Is there anything you would like to improve?', 'Where does your internal team need additional support?'] },
    { stage: 'Stage 7 — Impact and priority', questions: ['What happens commercially if that remains the same?', 'How important is improving that area over the next 6 to 12 months?', 'Is this already part of the firm plans for 2027?'] },
  ]

  // objection responses (matched to firm history)
  const firmObjections = objections.map(o => o.objection_type || o.notes).filter(Boolean)

  // case studies relevant (generic list, no auto-select)
  const caseStudies = db.prepare('SELECT * FROM case_studies').all()

  // data gaps
  const dataGaps = []
  if (!c.employees_evidence) dataGaps.push('Headcount evidence missing')
  if (!primary.email) dataGaps.push('Contact email missing')
  if (!primary.phone_direct && !primary.phone_main) dataGaps.push('No phone route')
  if (!c.growth_signals && verifiedSignals.length === 0) dataGaps.push('No verified growth signal — use general opening')
  if (!c.existing_agency) dataGaps.push('Agency status unknown')
  if (!c.website_info) dataGaps.push('Website info missing')
  if (!c.marketing_info) dataGaps.push('Marketing structure unknown')
  if (calls.length === 0) dataGaps.push('No prior call history')

  // confidence indicators
  const confidence = {
    headcount: c.employees_evidence ? 'Verified' : 'Unverified',
    phone_route: primary.phone_direct || primary.phone_main ? 'Verified' : 'Missing',
    contact_role: primary.title ? 'Verified' : 'Unverified',
    growth_signal: verifiedSignals.length > 0 ? 'Verified' : (c.growth_signals ? 'Unverified' : 'None'),
    firm_data: c.last_verified ? 'Verified' : 'Unverified',
  }

  return {
    firm: {
      id: c.id, name: c.name, website: c.website, location: c.location,
      employees: c.employees, employees_evidence: c.employees_evidence,
      practice_areas: c.practice_areas, traffic_light: c.traffic_light,
      traffic_reason: c.traffic_reason, qualification_status: c.qualification_status,
      calling_restrictions: c.calling_restrictions, restriction_reason: c.restriction_reason,
      existing_agency: c.existing_agency, growth_signals: c.growth_signals,
      recruitment_signals: c.recruitment_signals, website_info: c.website_info,
      marketing_info: c.marketing_info, seo_info: c.seo_info, ppc_info: c.ppc_info,
      touch_count: c.touch_count, last_outcome: c.last_outcome,
      next_action: c.next_action, follow_up_date: c.follow_up_date,
      last_verified: c.last_verified, notes: c.notes,
    },
    contact: {
      id: primary.id, name: primary.name, title: primary.title, email: primary.email,
      phone_direct: primary.phone_direct, phone_main: primary.phone_main,
      department: primary.department, is_primary: primary.is_primary,
    },
    all_contacts: contacts,
    clearance: sel.clearance,
    phone: sel.phone,
    route_type: sel.route_type,
    score: sel.score,
    why_selected: sel.why_recommended,
    confidence,
    phone_history: calls.map(x => ({
      date: x.date, outcome: x.outcome, who_answered: x.who_answered,
      discussed: x.discussed, objections: x.objections, growth_priorities: x.growth_priorities,
      next_action: x.next_action, follow_up_date: x.follow_up_date,
    })),
    previous_objections: objections,
    open_followups: followups,
    buying_signals: signals,
    verified_signals: verifiedSignals,
    hypothesis_signals: hypothesisSignals,
    previous_activity: {
      lifetime_attempts: c.touch_count || 0,
      remaining_attempts: Math.max(0, 15 - (c.touch_count || 0)),
      latest_call_date: lastCall ? lastCall.date : null,
      latest_outcome: lastCall ? lastCall.outcome : null,
      last_confirmed_priority: lastCall ? lastCall.growth_priorities : null,
      current_agency: c.existing_agency || 'Unknown',
      nurture_instructions: c.next_action || 'None',
      current_next_action: c.next_action || 'None recorded',
    },
    talking_points: talkingPoints,
    script: {
      opening,
      relevance: relevance || null,
      stages: [
        { stage: 'Stage 0 — Before the call', title: 'Preparation', body: 'Gather correct firm, decision-maker, verified job title, verified phone route, current commercial trigger, previous call history, agency/internal support info, previous buyer responses, known growth priorities, restrictions, and correct next action. Prepare two or three firm-specific talking points. Do not invent a business signal, website problem, or agency relationship.' },
        { stage: 'Stage 1 — Opening', title: 'First 15 seconds', body: opening },
        { stage: 'Stage 2 — Relevance', title: 'Tailored relevance', body: relevance || 'Connect the firm situation to the commercial reason for calling using only verified context.' },
        { stage: 'Stage 3 — Growth priorities', title: 'Discover growth priorities', body: 'Start broad: "Which practice areas or types of work are you most focused on growing at the moment?" Then explore: "What is making that a priority?" "How is that going so far?" "What has been working well?" "What are you hoping to achieve over the next six to twelve months?"' },
        { stage: 'Stage 4 — Current position', title: 'Explore current position', body: '"How is marketing currently supporting those growth priorities?" "Which channels are bringing in most of the interest?" "How are the website, search and other marketing activity contributing?" "What is happening between someone first finding the firm and making an enquiry?"' },
        { stage: 'Stage 5 — Enquiry quality', title: 'Enquiry quality and performance', body: '"How are you finding the quality of those enquiries?" "Are they generally the type of work the partners want more of?" "Can you see which enquiries turn into actual instructed matters?" "How are you measuring the return on your marketing investment?"' },
        { stage: 'Stage 6 — Explore the gap', title: 'Explore the gap', body: '"What has been the main thing holding that back?" "What have you already tried?" "How has that worked?" "What does that make more difficult for the team?" "What is the commercial impact?" "What would you ideally like to improve?"' },
        { stage: 'Stage 7 — Repeat and confirm', title: 'Summarise and confirm', body: 'So, just to make sure I have understood, you are looking to grow [their priority], and at the moment [their confirmed situation] is making that more difficult. Have I got that right? Wait for confirmation.' },
        { stage: 'Stage 8 — Share one observation', title: 'Permission to share', body: 'Would it be alright if I shared one thing that stood out from our experience working with legal firms? Share one relevant, neutral observation. Do not list multiple website defects.' },
        { stage: 'Stage 9 — Case study', title: 'Relevant evidence', body: 'Only when a relevant challenge is confirmed, share one anonymised case study with exact figures. Ask if it resonates.' },
        { stage: 'Stage 10 — Seven-opportunity offer', title: 'Offer', body: 'Only after genuine commercial need identified. "What we can do is identify at least seven actionable revenue opportunities across the firm customer journey within 30 days... The firm can take those opportunities and implement them internally, or we can support the implementation." Not a guarantee of seven clients/cases/revenue. Not a free website audit.' },
        { stage: 'Stage 11 — Close', title: 'Close based on genuine interest', body: 'Summarise the prospect actual words. Connect to next step. Offer two genuine available options only when availability data exists. Never invent calendar availability.' },
      ],
      discovery,
      objections: firmObjections,
      case_studies: caseStudies,
      offer: {
        name: 'Seven revenue opportunities within 30 days',
        wording: 'Based on what you have mentioned about [their confirmed priority] and [their confirmed issue], I think there could be a worthwhile opportunity to look at the bigger picture. What we are looking to do is identify at least seven actionable revenue opportunities within 30 days across the journey from attracting the right people through to enquiries and instructed work. Your team can implement those opportunities internally, or we can support you with them. I think it would be worth getting Danny involved in a focused conversation to look at what that could mean for the firm.',
        note: 'This is not a guarantee of seven new clients, seven cases, a particular revenue figure, or a specific financial return. Only introduce after a genuine commercial priority or opportunity is identified.',
      },
      voicemail: 'Hi ' + firstName + ', it is Sashin from Distinct Strategies. ' + (signalText ? 'I noticed ' + signalText + ', and there was one thing I wanted to compare with you around how the firm is attracting the right enquiries and turning those into instructed work.' : 'I wanted to ask you a quick question about the firm current growth priorities and how the client journey is supporting them.') + ' Give me a call back when you have a moment. Again, it is Sashin from Distinct Strategies.',
      gatekeeper: 'Hi, it is Sashin calling from Distinct Strategies. We work exclusively with law firms. I am trying to speak with ' + primary.name + ' about the firm growth and marketing priorities. Are they available?',
      follow_up_guidance: 'Record the actual outcome immediately. If no answer: record genuine attempt, next permitted action. If voicemail: record accurately. If gatekeeper: record without pretending reached buyer. If buyer conversation: preserve actual discussion. If agreed callback: create accurate dated follow-up. If meeting: create correct workflow. If not interested: apply restriction. If removal request: suppress immediately. If email requested by buyer: create approved follow-up. If invalid number: mark route for repair.',
    },
    data_gaps: dataGaps,
    sources: {
      headcount: c.employees_evidence || 'Not verified',
      phone_route: (primary.phone_direct || primary.phone_main) + ' (contact record)',
      contact_role: primary.title + ' (contact record)',
      growth_signal: verifiedSignals.length > 0 ? verifiedSignals[0].evidence_url || 'CRM record' : 'None verified',
      firm_data: c.last_verified ? 'Verified ' + c.last_verified : 'Not verified',
    },
    can_start_session: sel.clearance.eligible,
  }
}

export function getNextCallQueue(skipIds = []) {
  return findNextCall(skipIds)
}
