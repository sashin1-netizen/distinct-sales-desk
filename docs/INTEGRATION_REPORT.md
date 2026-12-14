# Integration Report — Distinct Sales Desk

Date: 2026-12-14

## Genuinely connected (verified working)

| Integration | Status | Notes |
|---|---|---|
| AI / Ollama (local) | Connected | llama3.2:3b on cloud VM. Genuine inference verified (`genuine: true`). Health endpoint returns online + model available. |
| AI / Ollama (rule-based fallback) | Connected | Always available. No AI required. |
| Google Sheets (read-only) | Partially connected | Service account required. Read-only sync endpoint exists. Field mapping complete (58 columns). No live connection verified yet. |
| SQLite (internal CRM) | Connected | Full CRUD. 20/20 tests pass. |
| Backup / restore | Connected | db.backup() with WAL checkpoint. Verify endpoint confirms integrity. |

## Not connected (credentials or setup required)

| Integration | Status | What is needed |
|---|---|---|
| Google Sheets (write-back) | Not implemented | Service account + field mapping approval + conflict resolution testing |
| Outlook | Not configured | Azure AD app registration, OAuth2 credentials, Microsoft Graph permissions |
| Calendly | Not configured | Calendly API v2 token, webhook endpoint |
| Microsoft Teams | Not configured | Azure AD app, Teams bot registration, webhook |
| Apollo | Not configured | Apollo API key (account eligibility varies) |
| LinkedIn Sales Navigator | Not configured | Restricted — LinkedIn not accepting new partners for Sales Navigator API. Research links only. |
| Similarweb | Not configured | API key (account permissions) |
| SpyFu | Not configured | API key (account permissions) |

## Operations by access level

| Operation | Read | Write | Notes |
|---|---|---|---|
| Internal CRM CRUD | Yes | Yes | SQLite, tested |
| Call logging | Yes | Yes | Updates CRM, touch count, follow-ups |
| AI inference | Yes | N/A | Local Ollama, genuine verified |
| Google Sheets read | Yes (if configured) | No | Dry-run preview available |
| Google Sheets write-back | No | No | Preview + approve mode designed, not implemented |
| Outlook | No | No | Structure exists, no credentials |
| Calendly | No | No | Structure exists, no credentials |
| Teams | No | No | Structure exists, no credentials |
| Research tools | Links only | No | Direct research links generated |

## Workflows tested end-to-end

1. Login and authentication — tested
2. CRM company create/read/update — tested
3. Call log creation with CRM update — tested
4. Follow-up creation — tested
5. Qualification assessment — tested
6. Suspect handoff — tested
7. AI coach (rule-based fallback) — tested
8. AI daily summary (rule-based fallback) — tested
9. Next best call (blocked exclusion) — tested
10. Backup creation and verification — tested
11. CSV import — tested
12. Validation (missing name, invalid traffic light) — tested

## Workflows not yet tested

1. Google Sheets live read — needs service account
2. Google Sheets write-back — not implemented
3. Outlook email sync — needs Azure AD
4. Calendly booking sync — needs API token
5. Teams notifications — needs bot registration
6. Research tool API calls — needs API keys
7. Full browser-level (Playwright) — not installed
8. Mobile layout at 390px/768px — not verified
9. Backup/restore with realistic dataset (>2 companies) — not tested
10. First-login password change enforcement — not tested
11. Cloudflare Tunnel — not set up
12. Tunnel disconnection/recovery — not tested

## Account and subscription limitations

- Ollama Cloud: API key configured but account needs credits (paid). Disabled by default.
- LinkedIn Sales Navigator API: LinkedIn not accepting new partners. Research links only.
- Apollo: API access varies by endpoint and account eligibility.
- Similarweb/SpyFu: API access depends on account permissions.

## Security status

- API keys stored server-side in SQLite (ai_config table). Not exposed to frontend.
- Google Sheets service account: not yet configured.
- Microsoft OAuth tokens: not yet configured.
- No secrets in frontend code.
- Disconnect/revoke option available for each integration.
- Token expiration handling: not yet implemented (needs real tokens to test).

## Outstanding risks

1. Google Sheets write-back not implemented — cannot update live CRM yet.
2. No conflict resolution tested with real concurrent edits.
3. Backup/restore only tested with 2 companies — bulk data untested.
4. No browser-level E2E tests — UI interactions not verified.
5. Mobile layouts not verified at target breakpoints.
6. Cloudflare Tunnel not set up — Windows Ollama not reachable from hosted app.
7. Default password not changed by user.
8. No audit trail for external changes yet (sync_log table exists but untested with real data).

## Recommendation

Follow the staged approach:
1. Set up Google Sheets service account and test read-only sync with a copy of the live CRM.
2. Implement and test write-back in preview-and-approve mode.
3. Connect Outlook for email reconciliation.
4. Connect Calendly for booking tracking.
5. Add Teams for notifications.
6. Add research tools as links first, APIs later.
7. Run browser-level tests before production use.
