# CRM Field Mapping — Google Sheets "Leads" tab to Distinct Sales Desk

Spreadsheet ID: `1w2w2HabMQ0DNukpETongyOy85MH8uEFI7Qntt4bBXLE`
Sheet: `Leads`
Header row: 10
Data starts: row 11

## Column mapping

| # | Google Sheets column | App DB field | Notes |
|---|---|---|---|
| A | Business Name | companies.name | Primary identifier |
| B | Website | companies.website | |
| C | Website Checked? | (research metadata) | Store in notes or separate field |
| D | Contact Name | contacts.name | Primary contact |
| E | Position | contacts.title | |
| F | Mob Phone | contacts.phone_direct | Mobile — NEVER call per policy |
| G | Business Phone | contacts.phone_main | |
| H | Email | contacts.email | |
| I | Notes | companies.notes | Append, do not replace |
| J | Appointment Set | companies.follow_up_date / meetings | |
| K | Location | companies.location | |
| L | ICP / Territory Fit | companies.traffic_reason | |
| M-Q | BS1-BS5 scores | (research metadata) | Buying signals |
| R | BS Total /15 | (research metadata) | |
| S-W | WP1-WP5 scores | (research metadata) | Website performance |
| X | WP Total /15 | (research metadata) | |
| Y | Combined Score /30 | (research metadata) | |
| Z | Heat | companies.traffic_light (mapped) | Red/Amber/Green derived |
| AA | Primary Signal(s) | companies.growth_signals | |
| AB | Pain Summary | companies.notes (append) | |
| AC | Research Evidence / Date | companies.last_verified | |
| AD | Research Status | companies.qualification_status | |
| AE | Trigger Recency | (research metadata) | |
| AF | Evidence Confidence | (research metadata) | |
| AG | Contact Confidence | (research metadata) | |
| AH | Call Angle | companies.next_action | |
| AI | Pipeline Stage | companies.qualification_status | |
| AJ | Next Best Action | companies.next_action | |
| AK-AO | WP1-5 Evidence State | (research metadata) | |
| AP | Outcome Override | companies.last_outcome | |
| AQ | Master Outcome | companies.qualification_status | |
| AR | Outcome Detail | companies.notes (append) | |
| AS | Follow-up Date | companies.follow_up_date / follow_ups.agreed_date | |
| AT | Meeting Date / Time | meetings table | |
| AU | Meeting Result | (meeting metadata) | |
| AV | Touch Count | companies.touch_count | |
| AW | Last Call Date | call_logs.date | |
| AX | Last Call Outcome | call_logs.outcome | |
| AY | Lifecycle Mode | companies.calling_restrictions | |
| AZ | Auto Outcome | (automation metadata) | |
| BA | Baseline Outcome | (automation metadata) | |
| BB | Action Mode | companies.calling_restrictions | |
| BC | Next Action Override | companies.next_action | |
| BD | Auto Next Action | (automation metadata) | |
| BE | Final Next Action | companies.next_action | |
| BF | Next Eligible Override | (automation metadata) | |

## Key rules

1. **Match by Business Name** (column A), not row number.
2. **Append notes** — never replace existing notes.
3. **Never override opt-out/blocked** — check calling_restrictions before any update.
4. **Verify after write** — read back the row and confirm values.
5. **Audit trail** — record old value, new value, timestamp, who changed.
6. **Conflict detection** — if app and sheet differ, flag for review, do not silently overwrite.

## Sync stages

1. **Read-only**: Import Google Sheets data into app DB (CSV export or API read).
2. **Preview-and-approve**: Show proposed changes before writing.
3. **Controlled write-back**: Write to Google Sheets with verification and audit.

## Status

- Field mapping: COMPLETE
- Read-only import: Supported via CSV import endpoint (`/api/import/csv`)
- Live Google Sheets API sync: NOT IMPLEMENTED (requires service account credentials)
- Write-back: NOT IMPLEMENTED
