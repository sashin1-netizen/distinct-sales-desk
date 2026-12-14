import { execSync } from 'child_process'
import fs from 'fs'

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

const API_KEY = "ukcd_-dnBo4Qk44_x4dc2qmhJSbzW5pqYEKdr"
const MCP_URL = "https://data.globalmindsetmarketing.co.uk/mcp"

function mcpCall(tool, args) {
  const body = JSON.stringify({ jsonrpc: "2.0", method: "tools/call", params: { name: tool, arguments: args }, id: 1 })
  const escaped = body.replace(/'/g, "'\\''")
  const cmd = "curl -s -X POST \"" + MCP_URL + "\" -H \"Authorization: Bearer " + API_KEY + "\" -H \"Content-Type: application/json\" -H \"Accept: application/json, text/event-stream\" -d '" + escaped + "'"
  const output = execSync(cmd, { encoding: 'utf-8', timeout: 30000 })
  const lines = output.split("\n").filter(l => l.startsWith("data:"))
  if (lines.length === 0) return null
  return JSON.parse(lines[0].replace(/^data: /, ""))
}

function searchByName(name) {
  const d = mcpCall("search_by_name", { name })
  const text = d?.result?.content?.[0]?.text || ""
  const match = text.match(/\|\s*1\s*\|\s*([A-Z0-9]+)\s*\|/)
  return match ? match[1] : null
}

function lookupCompany(num) {
  const d = mcpCall("lookup_company", { company_number: num })
  const text = d?.result?.content?.[0]?.text || ""
  const match = text.match(/Employees \| (\d+)/)
  return match ? parseInt(match[1]) : null
}

const results = []
let callCount = 0
for (let i = 0; i < firms.length; i++) {
  const firm = firms[i]
  if (callCount >= 46) { console.log("Reached API limit at firm", i, "of", firms.length); break }
  try {
    const num = searchByName(firm)
    callCount++
    if (!num) { console.log((i+1)+".", firm, "-> no company number found"); results.push({ firm, employees: null, reason: "no_number" }); continue }
    const emp = lookupCompany(num)
    callCount++
    console.log((i+1)+".", firm, "->", num, "-> employees:", emp)
    results.push({ firm, company_number: num, employees: emp })
  } catch (e) {
    console.log((i+1)+".", firm, "-> ERROR:", e.message)
    results.push({ firm, employees: null, reason: "error: " + e.message })
  }
}

fs.writeFileSync('/tmp/enrich_results.json', JSON.stringify(results, null, 2))
console.log("\n=== SUMMARY ===")
console.log("Firms processed:", results.length, "of", firms.length)
console.log("With employee count:", results.filter(r => r.employees !== null).length)
console.log("No number:", results.filter(r => r.reason === "no_number").length)
console.log("Errors:", results.filter(r => r.reason && r.reason.startsWith("error")).length)
console.log("API calls used:", callCount)
