import { db } from '../db.js'

// Clear existing test companies
db.prepare('DELETE FROM companies').run()
db.prepare('DELETE FROM contacts').run()
db.prepare('DELETE FROM call_logs').run()
db.prepare('DELETE FROM follow_ups').run()
console.log('Cleared existing data')

const firms = [
  { name: "Littleton Chambers", contact: "Olivia Satge", role: "Marketing Manager", phone: "020 7797 8600", lifecycle: "ACTIVE", touches: 2, lastCall: "2026-09-22", lastOutcome: "No Answer", light: "Amber" },
  { name: "Russells Solicitors", contact: "Bianca Cole (Harris)", role: "Marketing Manager / EA", phone: "020 7439 8692", lifecycle: "ACTIVE", touches: 1, lastCall: "2026-09-29", lastOutcome: "Voicemail / LVM", light: "Amber" },
  { name: "BTMK Solicitors", contact: "Codey Gill", role: "Head of Marketing & Business Development", phone: "0330 058 5222", lifecycle: "ACTIVE", touches: 3, lastCall: "2026-08-19", lastOutcome: "Gatekeeper / Unavailable", light: "Amber" },
  { name: "South Square", contact: "Abby Alan / Ellie Trollope (maternity leave)", role: "Marketing Manager / EA to Chambers Director", phone: "020 7696 9900", lifecycle: "ACTIVE", touches: 1, lastCall: "2026-09-24", lastOutcome: "Voicemail / LVM", light: "Amber" },
  { name: "Sackers", contact: "Georgina Stewart", role: "Director of Business Development", phone: "020 7329 6699", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Everys Solicitors", contact: "Charlotte M. / Karen Bozorgpour", role: "Marketing Executive / Partner & Head of Marketing & BD", phone: "01392 477983", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Prettys Solicitors", contact: "Steve Hamblin", role: "Marketing Manager", phone: "01473 232121", lifecycle: "ACTIVE", touches: 1, lastCall: "2026-11-27", lastOutcome: "No Answer", light: "Amber" },
  { name: "Howard Kennedy LLP", contact: "Helen Loney", role: "Business Development & Marketing Director", phone: "020 3755 5000", lifecycle: "ACTIVE", touches: 3, lastCall: "2026-08-20", lastOutcome: "No Answer", light: "Amber" },
  { name: "Schofield Sweeney", contact: "Ann-Marie Keighley", role: "Marketing Director", phone: "0300 124 0406", lifecycle: "NURTURE", touches: 4, lastCall: "2026-09-28", lastOutcome: null, light: "Amber" },
  { name: "Boyes Turner", contact: "Dan Reeves", role: "Head of Marketing & Business Development", phone: "0118 959 7711", lifecycle: "ACTIVE", touches: 16, lastCall: "2026-11-26", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Harding Evans Solicitors", contact: "Haley Evans MCIM", role: "Head of Marketing", phone: "01633 244233", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Fenwick Elliott LLP", contact: "Tom Lee", role: "Head of Marketing & Business Development", phone: "020 7421 1986", lifecycle: "NURTURE", touches: 1, lastCall: "2026-09-29", lastOutcome: "Away from desk", light: "Amber" },
  { name: "Redkite Solicitors", contact: "Gemma Barnett", role: "Business Development & Marketing Director", phone: "029 2267 1473", lifecycle: "NURTURE", touches: 4, lastCall: "2026-10-23", lastOutcome: "Gatekeeper / Unavailable", light: "Amber" },
  { name: "Rothera Bray LLP", contact: "Susan Wilkinson", role: "Marketing Manager", phone: "01332 977 655", lifecycle: "NURTURE", touches: 1, lastCall: "2026-09-09", lastOutcome: "Spoke / Recent Relaunch / No External Review Now", light: "Amber" },
  { name: "Ronald Fletcher Baker LLP", contact: "Franek Buczkowski", role: "Head of Marketing", phone: "020 7613 1402", lifecycle: "NOT INTERESTED", touches: 9, lastCall: "2026-10-28", lastOutcome: "DM SPOKE — NO CURRENT NEED / RESEND EMAIL AGREED", light: "Amber" },
  { name: "Harper James", contact: "Helle Asquith", role: "Senior Marketing Manager – Client Growth", phone: "0800 689 1700", lifecycle: "ACTIVE", touches: 10, lastCall: "2026-11-02", lastOutcome: "No Answer", light: "Amber" },
  { name: "Maitland Chambers", contact: "Emma Williams", role: "Head of Marketing", phone: "020 7406 1200", lifecycle: "NURTURE", touches: 2, lastCall: "2026-09-01", lastOutcome: "Decision Maker / Covered / Future Follow-up", light: "Amber" },
  { name: "4 New Square Chambers", contact: "Louise Cochrane", role: "Head of Marketing", phone: "020 7822 2000", lifecycle: "NURTURE", touches: 4, lastCall: "2026-10-01", lastOutcome: "Voicemail - Direct", light: "Amber" },
  { name: "DMH Stallard LLP", contact: "Anne Hardy", role: "Head of Marketing", phone: "01293 605 000", lifecycle: "ACTIVE", touches: 16, lastCall: "2026-11-16", lastOutcome: "No Answer", light: "Amber" },
  { name: "The Barrister Group", contact: "Andy Cordina", role: "Head of Marketing", phone: "0333 242 0184", lifecycle: "OVER TOUCHES", touches: 9, lastCall: "2026-09-15", lastOutcome: "Gatekeeper / Unavailable", light: "Amber" },
  { name: "Enact Conveyancing", contact: "Kelly Harrison", role: "Digital Marketing Manager", phone: "0344 244 2000", lifecycle: "ACTIVE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Flint Bishop", contact: "Oliver Buckle", role: "Head of Marketing", phone: "01332 340 211", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Brick Court Chambers", contact: "Shirin Hamidi", role: "Head of Marketing", phone: "020 7520 9915", lifecycle: "ACTIVE", touches: 10, lastCall: "2026-11-03", lastOutcome: "Gatekeeper / Unavailable — annual leave until 06/11/26", light: "Amber" },
  { name: "Lightfoots Solicitors", contact: "Jenny Shaw", role: "Head of Marketing", phone: "01844 212 305", lifecycle: "NOT INTERESTED", touches: 1, lastCall: "2026-09-07", lastOutcome: "Not Interested", light: "Red" },
  { name: "Laceys Solicitors", contact: "Sam Burnand", role: "Head of Marketing", phone: "01202 377800", lifecycle: "ACTIVE", touches: 2, lastCall: "2026-11-27", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Aaron & Partners LLP", contact: "Pete Thornton", role: "Senior Marketing Executive", phone: "01244 405 555", lifecycle: "ACTIVE", touches: 2, lastCall: "2026-12-08", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Courmacs Legal", contact: "Yasmine Langford", role: "Marketing Manager", phone: "0330 341 0481", lifecycle: "ACTIVE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Ridley & Hall Solicitors", contact: "Jessica Nugent-Herrett", role: "Marketing & Business Development Lead", phone: "01484 538421", lifecycle: "NURTURE", touches: 2, lastCall: "2026-12-07", lastOutcome: "Voicemail", light: "Amber" },
  { name: "EMG Solicitors", contact: "Richard Linfoot", role: "Marketing Executive", phone: "0191 500 6989", lifecycle: "ACTIVE", touches: 6, lastCall: "2026-09-16", lastOutcome: "Voicemail - no message left", light: "Amber" },
  { name: "Buss Murton Law", contact: "Kelly Carter", role: "Marketing Executive", phone: "01892 510222", lifecycle: "ACTIVE", touches: 2, lastCall: "2026-09-22", lastOutcome: "No Answer - Main Line", light: "Amber" },
  { name: "39 Essex Chambers", contact: "Kieran Y.", role: "Marketing Executive", phone: "020 7832 1111", lifecycle: "ACTIVE", touches: 5, lastCall: "2026-10-15", lastOutcome: "Gatekeeper — Former Employee / Wrong Contact", light: "Amber" },
  { name: "QEB Hollis Whiteman", contact: "Berna Sponca", role: "Marketing & Communications Manager", phone: "020 7933 8855", lifecycle: "ACTIVE", touches: 6, lastCall: "2026-09-22", lastOutcome: "Gatekeeper / Unavailable", light: "Amber" },
  { name: "Seddons GSC", contact: "Saqib Sheikh", role: "Marketing and Business Development Executive", phone: "020 7725 8000", lifecycle: "ACTIVE", touches: 12, lastCall: "2026-11-19", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Boodle Hatfield LLP", contact: "Kelly Collyer", role: "Marketing & Communications Manager", phone: "020 7629 7411", lifecycle: "NOT INTERESTED", touches: 5, lastCall: "2026-10-05", lastOutcome: "Not Interested", light: "Red" },
  { name: "Simkins LLP", contact: "Duncan Robertson", role: "Head of Business Development & Marketing", phone: "020 7874 5600", lifecycle: "ACTIVE", touches: 12, lastCall: "2026-11-25", lastOutcome: "Gatekeeper / Unavailable", light: "Amber" },
  { name: "Field Seymour Parkes LLP", contact: "Lauren Niker", role: "Head of Marketing", phone: "0118 951 6370", lifecycle: "ACTIVE", touches: 15, lastCall: "2026-11-20", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Furley Page", contact: "Lois Lee", role: "Business Development Manager", phone: "01227 763939", lifecycle: "ACTIVE", touches: 13, lastCall: "2026-11-25", lastOutcome: "No Answer", light: "Amber" },
  { name: "BDBF LLP", contact: "Shirley Meyers", role: "Head of Marketing", phone: "020 3828 0350", lifecycle: "OVER TOUCHES", touches: 11, lastCall: "2026-09-15", lastOutcome: "15/09/26 voicemail", light: "Amber" },
  { name: "Stevens & Bolton LLP", contact: "Darren Cleveland", role: "Head of Business Development & Marketing", phone: "01483 302264", lifecycle: "ACTIVE", touches: 3, lastCall: "2026-11-04", lastOutcome: "Email Sent", light: "Amber" },
  { name: "Harbottle & Lewis LLP", contact: "Sarah Zokay-West", role: "Director of Business Development & Marketing", phone: "020 7667 5000", lifecycle: "ACTIVE", touches: 4, lastCall: "2026-09-08", lastOutcome: "Gatekeeper / Intro Calls Not Accepted", light: "Amber" },
  { name: "Woodfines Solicitors", contact: "Becky Covington", role: "Head of Marketing", phone: "0344 967 2505", lifecycle: "NOT INTERESTED", touches: 0, lastCall: null, lastOutcome: null, light: "Red" },
  { name: "Clarkson Wright & Jakes", contact: "Amy Hickman", role: "Marketing & Business Development Director", phone: "01689 887887", lifecycle: "NURTURE", touches: 1, lastCall: "2026-12-07", lastOutcome: "Spoke", light: "Amber" },
  { name: "Raworths LLP", contact: "Rachel Creer", role: "Marketing Manager", phone: "1423 566666", lifecycle: "NOT INTERESTED", touches: 0, lastCall: null, lastOutcome: null, light: "Red" },
  { name: "Roythornes Solicitors", contact: "Mark Dodds", role: "Marketing Manager", phone: "01775 764151", lifecycle: "NOT INTERESTED", touches: 0, lastCall: null, lastOutcome: null, light: "Red" },
  { name: "Machins Solicitors", contact: "Sonya Gosling", role: "Marketing Manager", phone: "01582 514 000", lifecycle: "NOT INTERESTED", touches: 0, lastCall: null, lastOutcome: null, light: "Red" },
  { name: "Barr Ellison Law", contact: "Michael Denmead", role: "Marketing Director", phone: "01223 417201", lifecycle: "OVER TOUCHES", touches: 3, lastCall: "2026-10-06", lastOutcome: "VM", light: "Amber" },
  { name: "Oliver & Co Solicitors", contact: "Helen Davies", role: "Head of Marketing", phone: "01244 312306", lifecycle: "NURTURE", touches: 5, lastCall: "2026-11-26", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Farrar's Building", contact: "Kelly Penstone-Smith", role: "Marketing & Fees Manager", phone: "020 7583 9241", lifecycle: "OVER TOUCHES", touches: 4, lastCall: "2026-09-22", lastOutcome: "4", light: "Amber" },
  { name: "Sills & Betteridge LLP", contact: "Jennifer Lowe", role: "Marketing Director", phone: "01522 542211", lifecycle: "ACTIVE", touches: 3, lastCall: "2026-11-26", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Pump Court Chambers", contact: "Andrew Grosvenor", role: "Head of Marketing", phone: "020 7353 0711", lifecycle: "NOT INTERESTED", touches: 0, lastCall: null, lastOutcome: null, light: "Red" },
  { name: "Essex Court Chambers", contact: "Phil Desmondez", role: "Head of Marketing", phone: "020 7813 8000", lifecycle: "NURTURE", touches: 1, lastCall: "2026-09-15", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Warners Solicitors", contact: "Kirsty Humphrey", role: "Marketing Manager", phone: "01732 770660", lifecycle: "NURTURE", touches: 2, lastCall: "2026-09-07", lastOutcome: "Connected – redesign still at beginning; check back in a few months", light: "Amber" },
  { name: "Inprova", contact: "Stephanie Weatherall / Anthony Boffey (new contact)", role: "Marketing Manager", phone: "44 1925 282360", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Old Square Chambers", contact: "Margarida Dengucho", role: "Marketing Manager", phone: "020 7691 0300", lifecycle: "NOT INTERESTED", touches: 1, lastCall: "2026-10-07", lastOutcome: "Not Interested / Website Redevelopment Underway", light: "Red" },
  { name: "Greene & Greene", contact: "Laura Watts", role: "Marketing Manager", phone: "01284 762211", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Lester Aldridge LLP", contact: "Catriona Russell / Lesley Fereti", role: "Marketing Manager / Head of Marketing", phone: "023 8082 7400", lifecycle: "NURTURE", touches: 4, lastCall: "2026-12-07", lastOutcome: "No Answer", light: "Amber" },
  { name: "Cripps LLP", contact: "Natalia Slattery", role: "Head of Business Development", phone: "01892 515 121", lifecycle: "NOT INTERESTED", touches: 5, lastCall: "2026-10-30", lastOutcome: "Voicemail", light: "Red" },
  { name: "Monckton Chambers", contact: "Claire Bowers", role: "Marketing Manager", phone: "020 7405 7211", lifecycle: "NURTURE", touches: 4, lastCall: "2026-11-03", lastOutcome: "Gatekeeper / Unavailable — not in office", light: "Amber" },
  { name: "KJ Smith Solicitors", contact: "Jessica Bouwer", role: "Head of Marketing", phone: "0330 043 3460", lifecycle: "NURTURE", touches: 7, lastCall: "2026-09-10", lastOutcome: "No Answer / Business Line", light: "Amber" },
  { name: "Brodies LLP", contact: "Julie McConnell", role: "Business Development & Marketing Director", phone: "+44 (0)20 3780 7501", lifecycle: "OVER TOUCHES", touches: 8, lastCall: "2026-09-24", lastOutcome: "Voicemail", light: "Amber" },
  { name: "RPC", contact: "Lauren Webb", role: "Head of Communications and Marketing", phone: "+44 20 3060 6000", lifecycle: "NOT INTERESTED", touches: 5, lastCall: "2026-09-16", lastOutcome: "Voicemail (no message left)", light: "Red" },
  { name: "Fletchers Solicitors", contact: "Michelle Beat", role: "Director of Business Development", phone: "0330 175 8740", lifecycle: "NURTURE", touches: 5, lastCall: "2026-09-23", lastOutcome: "No Answer - Business Line", light: "Amber" },
  { name: "HCB Solicitors", contact: "Mike Hayne", role: "Business Development Manager", phone: "02920 291 704", lifecycle: "NURTURE", touches: 3, lastCall: "2026-09-11", lastOutcome: "Live DM / Timing Nurture", light: "Amber" },
  { name: "Bryan Cave Leighton Paisner LLP", contact: "Alessandra Almeida Jones", role: "Global Chief Marketing Officer", phone: "+44 (0)20 3400 1000", lifecycle: "ACTIVE", touches: 5, lastCall: "2026-09-16", lastOutcome: "Voicemail - Direct / No LVM", light: "Amber" },
  { name: "Red Lion Chambers", contact: "Maurice MacSweeney", role: "Client & Business Development Director", phone: "020 7520 6000", lifecycle: "ACTIVE", touches: 6, lastCall: "2026-09-15", lastOutcome: "Email Sent", light: "Amber" },
  { name: "Cardium Law", contact: "Shuting Sun", role: "Technology Director", phone: "+44 (0)20 7101 4888", lifecycle: "ACTIVE", touches: 1, lastCall: "2026-09-04", lastOutcome: "Voicemail / LVM", light: "Amber" },
  { name: "Arbor Law", contact: "Simon Marshall", role: "Fractional Chief Marketing Officer", phone: "+44 (0)20 7355 0540", lifecycle: "NURTURE", touches: 1, lastCall: "2026-09-04", lastOutcome: "No Answer - Direct/Business Line", light: "Amber" },
  { name: "Shoosmiths LLP", contact: "Shama Perera", role: "Director of Business Development & Marketing", phone: "+44 (0)20 7282 4100", lifecycle: "MEETING", touches: 4, lastCall: "2026-09-30", lastOutcome: "Voicemail", light: "Green" },
  { name: "Crown Office Chambers", contact: "Rebecca Woollard", role: "Marketing Manager", phone: "020 7797 8100", lifecycle: "NOT INTERESTED", touches: 5, lastCall: "2026-09-16", lastOutcome: "Not Interested - live DM 16/09/26", light: "Red" },
  { name: "gunnercooke LLP", contact: "Vanessa Ashworth", role: "Marketing & Business Development Director", phone: "0333 014 3401", lifecycle: "ACTIVE", touches: 1, lastCall: "2026-09-09", lastOutcome: "Gatekeeper / No Intro Calls or Emails", light: "Amber" },
  { name: "Penningtons Manches Cooper", contact: "Rachel Dawes", role: "Global Business Development and Marketing Director", phone: "+44 (0)20 7457 3000", lifecycle: "ACTIVE", touches: 11, lastCall: "2026-11-17", lastOutcome: "Gatekeeper / In Meeting", light: "Amber" },
  { name: "Lewis Silkin LLP", contact: "Jenny Stebbing", role: "Chief Marketing Officer", phone: "+44 (0)20 7074 8000", lifecycle: "ACTIVE", touches: 8, lastCall: "2026-10-30", lastOutcome: "Voicemail", light: "Amber" },
  { name: "GT Stewart Solicitors", contact: "Paaris Kazmi", role: "Marketing Executive", phone: "020 3012 1482", lifecycle: "ACTIVE", touches: 0, lastCall: "2026-12-02", lastOutcome: "No Answer", light: "Amber" },
  { name: "Schofield Sweeney", contact: "Steve Crow", role: "Business Development Director", phone: "01274 350 800", lifecycle: "NURTURE", touches: 0, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Fisher Phillips LLP", contact: "Nikki Samant-Jones", role: "Director of Business Affairs", phone: "+44 20 8323 3700", lifecycle: "ACTIVE", touches: 2, lastCall: null, lastOutcome: null, light: "Amber" },
  { name: "Maucher Jenkins", contact: "John Daughtrey", role: "Head of Business Development & Marketing", phone: "020 7931 7141", lifecycle: "ACTIVE", touches: 10, lastCall: "2026-11-09", lastOutcome: "Email Requested", light: "Amber" },
  { name: "Cooley LLP", contact: "Craig Davis", role: "Director of Marketing – Europe", phone: "+44 (0)20 7583 4055", lifecycle: "ACTIVE", touches: 1, lastCall: "2026-10-06", lastOutcome: "Wrong POC", light: "Amber" },
  { name: "Duncan Lewis Solicitors", contact: "Steve Still", role: "Head of Marketing & Business Development", phone: null, lifecycle: "NURTURE", touches: 1, lastCall: "2026-10-07", lastOutcome: "Email Requested", light: "Amber" },
  { name: "Winckworth Sherwood LLP", contact: "Adam Seymour", role: "Director of Business Development and Marketing", phone: "020 7593 5000", lifecycle: "NOT INTERESTED", touches: 0, lastCall: null, lastOutcome: null, light: "Red" },
  { name: "Three Crowns LLP", contact: "Simon Agar", role: "Director of Business Development & Marketing", phone: "020 3530 7959", lifecycle: "ACTIVE", touches: 14, lastCall: "2026-11-18", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Devonshires", contact: "Nicholas Barrows", role: "Chief Marketing Officer", phone: "020 7065 1996", lifecycle: "ACTIVE", touches: 14, lastCall: "2026-11-12", lastOutcome: "Gatekeeper / Unavailable", light: "Amber" },
  { name: "XXIV Old Buildings", contact: "Ariana Hayward-Kourabas", role: "Marketing Manager", phone: "020 7691 2424", lifecycle: "NOT INTERESTED", touches: 3, lastCall: "2026-10-13", lastOutcome: "Spoke to Ariana Hayward-Kourabas — Not Interested", light: "Red" },
  { name: "Lindsays", contact: "Karen Slaughter", role: "Marketing Communications Manager", phone: "0131 229 1212", lifecycle: "ACTIVE", touches: 3, lastCall: "2026-11-26", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Blackstone Chambers", contact: "Alec Parsons-Smith", role: "Marketing Manager", phone: "+44 20 7583 1770", lifecycle: "NURTURE", touches: 2, lastCall: "2026-11-03", lastOutcome: "Voicemail", light: "Amber" },
  { name: "Dentons", contact: "Damian Taylor", role: "Historical/research contact", phone: null, lifecycle: "NOT INTERESTED", touches: 3, lastCall: "2026-10-06", lastOutcome: "No Answer", light: "Red" },
  { name: "9BR Chambers", contact: "Adrian Chapman", role: "Chambers Manager", phone: "020 7489 2727", lifecycle: "NOT INTERESTED", touches: 1, lastCall: "2026-10-12", lastOutcome: "Not Interested", light: "Red" },
  { name: "EIP Europe LLP", contact: "Shainaz Stewart", role: "Head of Marketing & Business Development", phone: "020 7440 9510", lifecycle: "NURTURE", touches: 4, lastCall: "2026-11-04", lastOutcome: "Callback — six-month deferral; no email requested", light: "Amber" },
]

console.log('Total firms:', firms.length)

function qualStatus(lifecycle) {
  if (lifecycle === 'MEETING') return 'Qualified'
  if (lifecycle === 'NOT INTERESTED') return 'Disqualified'
  return 'Unqualified'
}

const insertCompany = db.prepare(`INSERT INTO companies (name, website, location, country, touch_count, last_outcome, traffic_light, traffic_reason, next_action, qualification_status, calling_restrictions, source, notes)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)

const insertContact = db.prepare(`INSERT INTO contacts (company_id, name, title, phone_main, is_primary, notes) VALUES (?,?,?,?,?,?)`)

let inserted = 0
for (const f of firms) {
  const info = insertCompany.run(
    f.name, null, 'United Kingdom', 'United Kingdom',
    f.touches, f.lastOutcome, f.light, f.lifecycle, null,
    qualStatus(f.lifecycle), null, '14 DEC RE-ENGAGE',
    f.lifecycle + ' | ' + (f.lastOutcome || 'No calls yet')
  )
  const companyId = info.lastInsertRowid
  insertContact.run(companyId, f.contact, f.role, f.phone, 1, f.role)
  inserted++
}

console.log('Inserted', inserted, 'firms')
const count = db.prepare('SELECT COUNT(*) c FROM companies').get().c
console.log('Total companies in DB:', count)
const lights = db.prepare("SELECT traffic_light, COUNT(*) c FROM companies GROUP BY traffic_light").all()
console.log('Traffic lights:', JSON.stringify(lights))
const statuses = db.prepare("SELECT qualification_status, COUNT(*) c FROM companies GROUP BY qualification_status").all()
console.log('Qualification statuses:', JSON.stringify(statuses))
