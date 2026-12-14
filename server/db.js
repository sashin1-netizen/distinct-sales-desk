import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import { mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { seedKnowledgeRules } from './lib/knowledgeRules.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH || join(__dirname, '..', 'data', 'desk.db')
mkdirSync(dirname(DB_PATH), { recursive: true })

export const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

export function initSchema() {
  try { db.exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER DEFAULT 0') } catch {}
  try { db.exec('ALTER TABLE companies ADD COLUMN research_status TEXT DEFAULT "Not Started"') } catch {}
  try { db.exec('ALTER TABLE companies ADD COLUMN headcount_source TEXT') } catch {}
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    must_change_password INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS knowledge_rules (
    rule_id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    source TEXT,
    effective_date TEXT,
    priority TEXT DEFAULT 'Mandatory',
    mandatory INTEGER DEFAULT 1,
    affected_modules TEXT,
    enforcement_method TEXT,
    test_case TEXT,
    status TEXT DEFAULT 'Active',
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT UNIQUE,
    name TEXT NOT NULL,
    website TEXT,
    location TEXT,
    country TEXT DEFAULT 'United Kingdom',
    employees INTEGER,
    employees_evidence TEXT,
    research_status TEXT DEFAULT 'Not Started',
    headcount_source TEXT,
    practice_areas TEXT,
    marketing_info TEXT,
    existing_agency TEXT,
    seo_info TEXT,
    ppc_info TEXT,
    website_info TEXT,
    recruitment_signals TEXT,
    growth_signals TEXT,
    source TEXT,
    last_verified TEXT,
    notes TEXT,
    touch_count INTEGER DEFAULT 0,
    last_outcome TEXT,
    traffic_light TEXT DEFAULT 'Amber',
    traffic_reason TEXT,
    next_action TEXT,
    follow_up_date TEXT,
    qualification_status TEXT DEFAULT 'Unqualified',
    calling_restrictions TEXT,
    restriction_reason TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT,
    title TEXT,
    email TEXT,
    phone_direct TEXT,
    phone_main TEXT,
    department TEXT,
    is_primary INTEGER DEFAULT 0,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS call_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id),
    date TEXT NOT NULL,
    outcome TEXT,
    who_answered TEXT,
    discussed TEXT,
    objections TEXT,
    growth_priorities TEXT,
    marketing_situation TEXT,
    buying_signals TEXT,
    qualification TEXT,
    next_action TEXT,
    follow_up_date TEXT,
    touch_count_after INTEGER,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS follow_ups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id),
    reason TEXT,
    agreed_date TEXT,
    next_action TEXT,
    priority TEXT DEFAULT 'Medium',
    status TEXT DEFAULT 'Open',
    created_at TEXT DEFAULT (datetime('now')),
    completed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS objections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id),
    objection_type TEXT,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS case_studies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    practice_area TEXT,
    problem TEXT,
    previous_position TEXT,
    intervention TEXT,
    result TEXT,
    source TEXT,
    approved_usage TEXT,
    relevant_objection TEXT
  );
  CREATE TABLE IF NOT EXISTS knowledge_docs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT,
    content TEXT,
    uploaded_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS qualified_suspects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id),
    call_log_id INTEGER REFERENCES call_logs(id),
    summary TEXT,
    status TEXT DEFAULT 'Pending review',
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity TEXT,
    entity_id INTEGER,
    action TEXT,
    before_json TEXT,
    after_json TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_companies_light ON companies(traffic_light);
  CREATE INDEX IF NOT EXISTS idx_companies_name ON companies(name);
  CREATE INDEX IF NOT EXISTS idx_contacts_company ON contacts(company_id);
  CREATE INDEX IF NOT EXISTS idx_calls_company ON call_logs(company_id);
  CREATE INDEX IF NOT EXISTS idx_followups_status ON follow_ups(status);
  CREATE TABLE IF NOT EXISTS buying_signals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    signal_type TEXT,
    description TEXT,
    evidence_url TEXT,
    observed_date TEXT,
    verified INTEGER DEFAULT 0,
    hypothesis INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS qualification_assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    current_position TEXT,
    desired_position TEXT,
    growth_objectives TEXT,
    acquisition_channels TEXT,
    enquiry_volume TEXT,
    enquiry_quality TEXT,
    conversion TEXT,
    instructed_cases TEXT,
    measurement TEXT,
    agency_performance TEXT,
    budget TEXT,
    decision_authority TEXT,
    timing TEXT,
    gap_summary TEXT,
    classification TEXT,
    classification_reason TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS recovery_decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    call_log_id INTEGER REFERENCES call_logs(id),
    status TEXT NOT NULL,
    notes TEXT,
    decided_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS call_coach_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    prospect_text TEXT NOT NULL,
    analysis_json TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS ai_config (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE TABLE IF NOT EXISTS ai_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT,
    model TEXT,
    feature TEXT,
    tokens INTEGER,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    external_id TEXT,
    action TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    result TEXT,
    error TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS sync_conflicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    external_id TEXT,
    field TEXT,
    local_value TEXT,
    remote_value TEXT,
    status TEXT DEFAULT 'open',
    resolved_at TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS sync_errors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operation TEXT,
    entity TEXT,
    entity_id INTEGER,
    error TEXT,
    retry_count INTEGER DEFAULT 0,
    resolved INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS integrations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'not_configured',
    config_json TEXT,
    last_sync TEXT,
    last_error TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS sync_transactions (
    id TEXT PRIMARY KEY,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    external_id TEXT,
    changes_json TEXT NOT NULL,
    approved_by TEXT,
    approved_at TEXT,
    executed_at TEXT,
    verified INTEGER DEFAULT 0,
    rolled_back INTEGER DEFAULT 0,
    rolled_back_at TEXT,
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS research_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    legal_name TEXT,
    website TEXT,
    main_office_address TEXT,
    location TEXT,
    firm_type TEXT,
    practice_areas TEXT,
    employee_headcount INTEGER,
    headcount_source TEXT,
    source_url TEXT,
    verification_date TEXT,
    confidence TEXT DEFAULT 'Unverified',
    evidence_status TEXT DEFAULT 'Not Started',
    best_contact_name TEXT,
    contact_title TEXT,
    employer_attribution TEXT,
    role_verification_source TEXT,
    role_verification_date TEXT,
    phone_number TEXT,
    route_type TEXT,
    route_verification_source TEXT,
    route_verification_date TEXT,
    route_staffing_info TEXT,
    route_eligible INTEGER DEFAULT 0,
    research_status TEXT DEFAULT 'Not Started',
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_research_company ON research_records(company_id);
  CREATE TABLE IF NOT EXISTS calling_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id),
    started_at TEXT DEFAULT (datetime('now')),
    ended_at TEXT,
    mode TEXT DEFAULT 'live',
    notes_json TEXT,
    outcome TEXT,
    call_log_id INTEGER REFERENCES call_logs(id),
    review_json TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  `)
}

export function seedDefaults() {
  seedKnowledgeRules()
  const u = db.prepare('SELECT COUNT(*) c FROM users').get()
  if (u.c === 0) {
    const hash = bcrypt.hashSync('changeme', 10)
    db.prepare('INSERT INTO users (username, password_hash, must_change_password) VALUES (?,?,1)').run('sashin', hash)
    console.log('Seeded default user: sashin / changeme  (change this password)')
  }
  const cs = db.prepare('SELECT COUNT(*) c FROM case_studies').get()
  if (cs.c === 0) {
    const rows = [
      ['Probate / Private client', 'High cost per quotable lead', 'CPL £120, 30% quotable', 'SEO + conversion improvements', 'CPL reduced to £52; 70% quotable; +52% probate enquiries in 6 months', 'Case Studies PDF', 'Cost per quotable lead', 'Agency cost / performance'],
      ['Conveyancing', 'Low enquiry quality', 'CPL high, low quotable rate', 'SEO + landing pages', 'CPL reduced 36% (from £89 to £57); quotable 33% to 60%; 7x quoted case value', 'Case Studies PDF', 'Cost per lead / quotable', 'Agency cost / performance'],
      ['Immigration', 'Low non-brand visibility', 'Few non-brand clicks', 'SEO content + technical', 'Non-brand organic clicks +900%; immigration business pages +~2000%', 'Case Studies PDF', 'Non-brand traffic', 'No results / low traffic'],
    ]
    const ins = db.prepare('INSERT INTO case_studies (practice_area, problem, previous_position, intervention, result, source, approved_usage, relevant_objection) VALUES (?,?,?,?,?,?,?,?)')
    for (const r of rows) ins.run(...r)
  }
}