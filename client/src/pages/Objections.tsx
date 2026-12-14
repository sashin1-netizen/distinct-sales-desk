const playbooks: { title: string; agree: string; story: string; question: string }[] = [
  { title: 'We already have an agency.', agree: 'That makes sense — many good firms do.', story: 'One firm we worked with kept their agency but still found seven revenue opportunities in the customer journey they had missed, which they implemented alongside the agency and added instructed cases within 30 days.', question: 'How do you currently measure the enquiries your agency generates through to instructed cases?' },
  { title: 'We are happy with our agency.', agree: 'Glad to hear it — that is a good position to be in.', story: 'A happy client still let us review their journey and found gaps in conversion from enquiry to instruction that the agency was not covering.', question: 'When did you last review the full journey from first click to instructed case?' },
  { title: 'Our marketing is in-house.', agree: 'That is a real strength.', story: 'An in-house team we spoke to used our seven-opportunity review to complement their work and found quick wins they had not had time to explore.', question: 'What would you most like to improve about your current enquiry flow?' },
  { title: 'Our website is fine.', agree: 'I agree — a good website matters.', story: 'A firm with a fine website still doubled quotable enquiries by improving landing pages and tracking.', question: 'How do you currently turn website visitors into instructed cases?' },
  { title: 'We get all our work through referrals.', agree: 'Referrals are the best kind of work.', story: 'A referral-led firm added digital channels and grew total matters without reducing referrals.', question: 'Would you like more of the right kind of matters on top of referrals?' },
  { title: 'We have no budget.', agree: 'I understand — budgets are tight.', story: 'One firm started with the seven free opportunities and only invested after seeing results.', question: 'If we found seven things you could implement yourselves within 30 days, would that be useful?' },
  { title: 'Your services are too expensive.', agree: 'Cost matters.', story: 'A client reduced cost per quotable lead from £120 to £52 — a 57% drop — so the investment paid for itself.', question: 'What cost per lead would make this worthwhile for you?' },
  { title: 'We are too busy.', agree: 'Being busy is a good problem.', story: 'A busy firm used 2027 planning to prioritise the highest-impact changes.', question: 'Shall we look ahead to your 2027 priorities and pick the top three?' },
  { title: 'Send me an email.', agree: 'Happy to.', story: 'I will send a short, tailored note with one relevant case study.', question: 'What would you most like to see in that email?' },
  { title: 'We are not interested.', agree: 'I respect that.', story: 'No story — stop.', question: 'Is it a firm no, or just not right now?' },
]

export default function Objections() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Objection library</h1>
      <p className="text-sm text-slate-500">Method: Agree → anonymised client story → question. Never disclose client names.</p>
      <div className="space-y-3">
        {playbooks.map(p => (
          <div key={p.title} className="bg-white rounded-lg shadow p-4">
            <h3 className="font-semibold text-brand-700">{p.title}</h3>
            <div className="text-sm mt-2 space-y-1">
              <div><b>Agree:</b> {p.agree}</div>
              <div><b>Story:</b> {p.story}</div>
              <div><b>Question:</b> {p.question}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
