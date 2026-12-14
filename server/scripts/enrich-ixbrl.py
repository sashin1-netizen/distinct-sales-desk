#!/usr/bin/env python3
"""Extract employee counts from UK Companies House iXBRL filings using ixbrlparse."""
import os, sys, json, time, urllib.request, urllib.parse, base64, re
from io import StringIO

API_KEY = os.environ.get("COMPANIES_HOUSE_API_KEY")
if not API_KEY:
    print("ERROR: Set COMPANIES_HOUSE_API_KEY env var")
    sys.exit(1)

CH_BASE = "https://api.company-information.service.gov.uk"
DOC_BASE = "https://document-api.companieshouse.gov.uk"

FIRMS = [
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

def make_auth_header():
    creds = base64.b64encode(f"{API_KEY}:".encode()).decode()
    return f"Basic {creds}"

def ch_api(path):
    url = f"{CH_BASE}{path}"
    req = urllib.request.Request(url)
    req.add_header("Authorization", make_auth_header())
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read())
    except Exception:
        return None

def doc_api(path):
    url = f"{DOC_BASE}{path}"
    req = urllib.request.Request(url)
    req.add_header("Authorization", make_auth_header())
    req.add_header("Accept", "application/xhtml+xml")
    # Handle S3 redirect: strip auth header on redirect
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None
    opener = urllib.request.build_opener(NoRedirect)
    try:
        try:
            resp = opener.open(req, timeout=30)
            return resp.read()
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                new_url = e.headers.get("Location")
                if not new_url:
                    return None
                req2 = urllib.request.Request(new_url)
                req2.add_header("Accept", "application/xhtml+xml")
                with urllib.request.urlopen(req2, timeout=30) as resp2:
                    return resp2.read()
            return None
    except Exception:
        return None

def search_company(name):
    data = ch_api(f"/search/companies?q={urllib.parse.quote(name)}&items_per_page=5")
    if not data or not data.get("items"):
        return None
    for item in data["items"]:
        if item.get("title", "").lower() == name.lower():
            return item
    return data["items"][0]

def get_employee_count(company_number):
    data = ch_api(f"/company/{company_number}/filing-history?category=accounts&items_per_page=5")
    if not data:
        return None, "no_filings"
    filings = data.get("items", [])
    if not filings:
        return None, "no_filings"

    for filing in filings:
        doc_link = filing.get("links", {}).get("document_metadata")
        if not doc_link:
            continue
        doc_id = doc_link.split("/")[-1]
        content = doc_api(f"/document/{doc_id}/content")
        if not content:
            continue
        try:
            from ixbrlparse import IXBRL
            doc = IXBRL(StringIO(content.decode("utf-8", errors="replace")))
        except Exception:
            continue

        employee_concepts = {
            "averagenumberemployeesduringperiod",
            "entityaveragenumberofemployeesduringtheperiod",
            "employeenumbers",
            "averagenumberofemployees",
        }

        best_value = None
        best_date = None

        for item in doc.numeric:
            try:
                name = item.name or ""
                if ":" in name:
                    name = name.rsplit(":", 1)[-1]
                norm = re.sub(r"[-_]", "", name).lower()
                if norm not in employee_concepts:
                    continue
                value = item.value
                if value is None:
                    continue
                try:
                    value = int(round(float(value)))
                except (ValueError, TypeError):
                    continue
                if value < 0 or value > 1000000:
                    continue

                ctx_date = None
                if hasattr(item, "context") and item.context:
                    ctx = item.context
                    if hasattr(ctx, "enddate") and ctx.enddate:
                        ctx_date = str(ctx.enddate)
                    elif hasattr(ctx, "instant") and ctx.instant:
                        ctx_date = str(ctx.instant)

                if best_date is None or (ctx_date and ctx_date > best_date):
                    best_value = value
                    best_date = ctx_date
            except Exception:
                continue

        if best_value is not None:
            return best_value, f"ixbrl:{best_date}"

    return None, "no_employee_data"

def main():
    existing = []
    try:
        with open("/tmp/enrich_results_ixbrl.json") as f:
            existing = json.load(f)
    except FileNotFoundError:
        pass
    done = {r["firm"] for r in existing if r.get("employees") is not None}
    results = list(existing)
    call_count = 0
    processed = 0

    for i, firm in enumerate(FIRMS):
        if firm in done:
            print(f"{i+1}. {firm} -> already done, skipping")
            continue
        print(f"{i+1}. {firm} -> searching...")
        try:
            search_result = search_company(firm)
            call_count += 1
            if not search_result:
                print("   -> no company found")
                results.append({"firm": firm, "employees": None, "reason": "no_company"})
                continue
            num = search_result.get("company_number")
            print(f"   -> found: {search_result.get('title')} ({num})")
            emp, source = get_employee_count(num)
            call_count += 3
            print(f"   -> employees: {emp} (source: {source})")
            results.append({"firm": firm, "company_number": num, "employees": emp, "source": source})
            if emp is not None:
                processed += 1
                done.add(firm)
        except Exception as e:
            print(f"   -> ERROR: {e}")
            results.append({"firm": firm, "employees": None, "reason": f"error: {e}"})

        if (i + 1) % 10 == 0:
            with open("/tmp/enrich_results_ixbrl.json", "w") as f:
                json.dump(results, f, indent=2)
        time.sleep(0.3)

    with open("/tmp/enrich_results_ixbrl.json", "w") as f:
        json.dump(results, f, indent=2)

    print("\n=== SUMMARY ===")
    print(f"Firms processed this run: {processed}")
    print(f"Total with employee count: {sum(1 for r in results if r.get('employees') is not None)}")
    print(f"Total without: {sum(1 for r in results if r.get('employees') is None)}")
    print(f"API calls used: ~{call_count}")

if __name__ == "__main__":
    main()
