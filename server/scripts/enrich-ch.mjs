// Enrichment script using Companies House API (free, 600 req/5min)
// Requires: COMPANIES_HOUSE_API_KEY environment variable
// Get a free key at: https://developer.company-information.service.gov.uk/
// Usage: COMPANIES_HOUSE_API_KEY=your_key node server/scripts/enrich-ch.mjs

import { execSync } from 'child_process'
import fs from 'fs'

const API_KEY = process.env.COMPANIES_HOUSE_API_KEY
if (!API_KEY) {
  console.error("ERROR: Set COMPANIES_HOUSE_API_KEY env var.")
  console.error("Get a free key at: https://developer.company-information.service.gov.uk/")
  process.exit(1)
}

const CH_BASE = "https://api.company-information.service.gov.uk"
const DOC_BASE = "https://document-api.companieshouse.gov.uk"

const firms = [
  "Littleton Chambers","Russells Solicitors","BTMK Solicitors","South Square","Sackers",
  "Everys Solicitors","Prettys Solicitors","Howard Kennedy LLP","Schofield Sweeney","Boyes Turner",
  "Harding Evans Solicitors","Fenwick Elliott LLP","Redkite Solicitors","Rothera Bray LLP",
  "Ronald Fletcher Baker LLP","Harper James","Maitland Chambers","4 New Square Chambers",
  "DMH Stallard LLP","The Barrister Group","Enact Conveyancing","Flint Bishop","Brick Court Chambers",
  "Lightfoots Solicitors","Laceys Solicitors","Aaron & Partners LLP","Courmacs Legal",
  "Ridley & Hall Solicitors","EMG Solicitors","Buss Murton Law","39 Essex Chambers",
  "QEB Hollis Whiteman","Seddons GSC","Boodle Hatfield LLP","Simkins LLP",
  "Field Seymour Parkes LLP","Furley Page","BDBF LLP","Stevens & Bolton LLP",
  "Harbottle & Lewis LLP","Woodfines Solicitors","Clarkson Wright & Jakes","Raworths LLP",
  "Roythornes Solicitors","Machins Solicitors","Barr Ellison Law","Oliver & Co Solicitors",
  "Farrar's Building","Sills & Betteridge LLP","Pump Court Chambers","Essex Court Chambers",
  "Warners Solicitors","Inprova","Old Square Chambers","Greene & Greene","Lester Aldridge LLP",
  "Cripps LLP","Monckton Chambers","KJ Smith Solicitors","Brodies LLP","RPC",
  "Fletchers Solicitors","HCB Solicitors","Bryan Cave Leighton Paisner LLP","Red Lion Chambers",
  "Cardium Law","Arbor Law","Shoosmiths LLP","Crown Office Chambers","gunnercooke LLP",
  "Penningtons Manches Cooper","Lewis Silkin LLP","GT Stewart Solicitors","Fisher Phillips LLP",
  "Maucher Jenkins","Cooley LLP","Duncan Lewis Solicitors","Winckworth Sherwood LLP",
  "Three Crowns LLP","Devonshires","XXIV Old Buildings","Lindsays","Blackstone Chambers",
  "Dentons","9BR Chambers","EIP Europe LLP"
]

function chApi(path) {
  const cmd = `curl -s -u "${API_KEY}:" "https://api.company-information.service.gov.uk${path}"`
  try {
    return JSON.parse(execSync(cmd, { encoding: 'utf-8', timeout: 15000 }))
  } catch (e) {
    return null
  }
}

function docApi(path) {
  const cmd = `curl -s -u "${API_KEY}:" -H "Accept: application/xhtml+xml" "https://document-api.companieshouse.gov.uk${path}"`
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout: 30000 })
  } catch (e) {
    return null
  }
}

function searchCompany(name) {
  const data = chApi(`/search/companies?q=${encodeURIComponent(name)}&items_per_page=5`)
  if (!data?.items?.length) return null
  // Prefer exact name match
  const exact = data.items.find(i => i.title.toLowerCase() === name.toLowerCase())
  return exact || data.items[0]
}

function getCompanyNumber(result) {
  return result?.company_number || null
}

function getFilingHistory(companyNumber) {
  const data = chApi(`/company/${companyNumber}/filing-history?categories=accounts&items_per_page=5`)
  return data?.items || []
}

function getEmployeeCount(companyNumber) {
  const filings = getFilingHistory(companyNumber)
  if (!filings.length) return null

  // Try the most recent accounts filing
  for (const filing of filings) {
    const docLink = filing.links?.document_metadata
    if (!docLink) continue

    // Extract document ID from the link
    const docId = docLink.split('/').pop()
    if (!docId) continue

    const content = docApi(`/document/${docId}/content`)
    if (!content) continue

    // Search for employee count in iXBRL
    const patterns = [
      /AverageNumberEmployeesDuringPeriod[^>]*>(\d+)/i,
      /NumberEmployees[^>]*>(\d+)/i,
      /AverageNumberOfEmployees[^>]*>(\d+)/i,
      /Employees[^>]*>(\d+)/i,
      /average.*employees.*?(\d+)/is,
      /number.*employees.*?(\d+)/is,
    ]

    for (const pattern of patterns) {
      const match = content.match(pattern)
      if (match) {
        const num = parseInt(match[1])
        if (num > 0 && num < 100000) return num
      }
    }
  }
  return null
}

async function main() {
  // Load existing results to skip already-processed firms
  let existing = []
  try {
    existing = JSON.parse(fs.readFileSync('/tmp/enrich_results.json', 'utf-8'))
  } catch {}
  const done = new Set(existing.filter(r => r.employees !== null).map(r => r.firm))

  const results = [...existing]
  let callCount = 0
  let processed = 0

  for (let i = 0; i < firms.length; i++) {
    const firm = firms[i]
    if (done.has(firm)) { console.log((i+1)+".", firm, "-> already done, skipping"); continue }
    if (callCount >= 580) { console.log("Reached API limit at firm", i, "of", firms.length); break }

    try {
      console.log((i+1)+".", firm, "-> searching...")
      const searchResult = searchCompany(firm)
      callCount++
      if (!searchResult) { console.log("   -> no company found"); results.push({ firm, employees: null, reason: "no_company" }); continue }

      const num = getCompanyNumber(searchResult)
      console.log("   -> found:", searchResult.title, "(", num, ")")

      const emp = getEmployeeCount(num)
      // getEmployeeCount makes ~3 API calls (filing history + document)
      callCount += 3
      console.log("   -> employees:", emp)
      results.push({ firm, company_number: num, employees: emp, source: "companies_house_ixbrl" })
      processed++
    } catch (e) {
      console.log("   -> ERROR:", e.message)
      results.push({ firm, employees: null, reason: "error: " + e.message })
    }

    // Small delay to be polite
    await new Promise(r => setTimeout(r, 200))
  }

  fs.writeFileSync('/tmp/enrich_results_ch.json', JSON.stringify(results, null, 2))
  console.log("\n=== SUMMARY ===")
  console.log("Firms processed this run:", processed)
  console.log("Total with employee count:", results.filter(r => r.employees !== null).length)
  console.log("Total without:", results.filter(r => r.employees === null).length)
  console.log("API calls used:", callCount)
}

main().catch(e => { console.error(e); process.exit(1) })
EOF
echo "created"