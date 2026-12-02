import 'dotenv/config';
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';
import { db } from './db.ts';

export const POSTGRES_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS studies (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  research_question TEXT NOT NULL,
  modality TEXT NOT NULL CHECK (modality IN ('traditional', 'realtime')),
  variant TEXT NOT NULL CHECK (variant IN ('classical', 'modified')),
  expert_criteria TEXT NOT NULL,
  target_panel_size INTEGER NOT NULL DEFAULT 12,
  max_rounds INTEGER NOT NULL DEFAULT 3,
  current_round INTEGER NOT NULL DEFAULT 1,
  round_status TEXT NOT NULL DEFAULT 'open' CHECK (round_status IN ('draft', 'open', 'closed', 'completed')),
  consensus_rule_type TEXT NOT NULL DEFAULT 'combined' CHECK (consensus_rule_type IN ('percentage_top2', 'iqr', 'combined')),
  consensus_threshold_pct DOUBLE PRECISION NOT NULL DEFAULT 75,
  consensus_max_iqr DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  stopping_rule TEXT NOT NULL,
  scale_type TEXT NOT NULL DEFAULT 'likert5' CHECK (scale_type IN ('likert5', 'likert7')),
  scale_labels_json TEXT NOT NULL,
  deadline TEXT,
  created_at TEXT NOT NULL,
  enable_multidim INTEGER NOT NULL DEFAULT 0,
  randomize_items INTEGER NOT NULL DEFAULT 0,
  framework_name TEXT NOT NULL DEFAULT '',
  email_subject_template TEXT NOT NULL DEFAULT '',
  email_body_template TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS panelists (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  anonymous_code TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  expertise_profile TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL UNIQUE,
  invited_at TEXT NOT NULL,
  stakeholder_group TEXT NOT NULL DEFAULT 'General',
  years_experience INTEGER NOT NULL DEFAULT 5,
  last_emailed_at TEXT,
  email_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  round_introduced INTEGER NOT NULL DEFAULT 1,
  item_type TEXT NOT NULL DEFAULT 'rating' CHECK (item_type IN ('rating', 'open_ended', 'multiple_choice')),
  category TEXT NOT NULL DEFAULT 'General',
  prompt TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  pro_args TEXT NOT NULL DEFAULT '',
  contra_args TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL DEFAULT '[]',
  allow_multiple INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS responses (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  panelist_id TEXT NOT NULL REFERENCES panelists(id) ON DELETE CASCADE,
  round INTEGER NOT NULL DEFAULT 1,
  score DOUBLE PRECISION,
  text_response TEXT NOT NULL DEFAULT '',
  revision_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  desirability DOUBLE PRECISION,
  impact DOUBLE PRECISION,
  confidence DOUBLE PRECISION,
  text_contra TEXT NOT NULL DEFAULT '',
  selected_options_json TEXT NOT NULL DEFAULT '[]',
  UNIQUE (item_id, panelist_id, round)
);

CREATE TABLE IF NOT EXISTS response_history (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  panelist_id TEXT NOT NULL REFERENCES panelists(id) ON DELETE CASCADE,
  round INTEGER NOT NULL DEFAULT 1,
  score DOUBLE PRECISION,
  text_response TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  desirability DOUBLE PRECISION,
  impact DOUBLE PRECISION,
  confidence DOUBLE PRECISION,
  text_contra TEXT NOT NULL DEFAULT '',
  selected_options_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS smtp_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  host TEXT NOT NULL DEFAULT '',
  port INTEGER NOT NULL DEFAULT 587,
  secure INTEGER NOT NULL DEFAULT 0,
  username TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL DEFAULT 'Plataforma Delphilab',
  from_email TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS email_logs (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  panelist_id TEXT REFERENCES panelists(id) ON DELETE SET NULL,
  recipient_name TEXT NOT NULL DEFAULT '',
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  delivery_mode TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT NOT NULL DEFAULT '',
  sent_at TEXT NOT NULL
);
`.trim();

export const SYNC_TABLES = [
  'studies',
  'panelists',
  'items',
  'responses',
  'response_history',
  'smtp_config',
  'email_logs',
] as const;

export interface DbSyncStatus {
  mode: 'supabase_https' | 'postgres_tcp' | 'sqlite_only';
  connected: boolean;
  host: string;
  supabaseUrl: string;
  hasSupabaseKey: boolean;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  rowCounts: Record<string, number>;
}

let lastSyncedAt: string | null = null;
let lastSyncError: string | null = null;
let activeMode: DbSyncStatus['mode'] = 'sqlite_only';
let connected = false;
let debounceTimer: NodeJS.Timeout | null = null;

function getSqliteRowCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of SYNC_TABLES) {
    const row = db.prepare(`SELECT COUNT(*) as cnt FROM ${t}`).get() as { cnt: number };
    counts[t] = row.cnt;
  }
  return counts;
}

export function getDbSyncStatus(): DbSyncStatus {
  return {
    mode: activeMode,
    connected,
    host: process.env.PGHOST || '',
    supabaseUrl: process.env.SUPABASE_URL || '',
    hasSupabaseKey: Boolean(process.env.SUPABASE_KEY),
    lastSyncedAt,
    lastSyncError,
    rowCounts: getSqliteRowCounts(),
  };
}

export async function syncAllToSupabase(): Promise<DbSyncStatus> {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseKey = (process.env.SUPABASE_KEY || '').trim();
  const pgHost = (process.env.PGHOST || '').trim();
  const pgPassword = (process.env.PGPASSWORD || '').trim();

  // 1. Prefer Supabase HTTPS REST (port 443) if API key is provided
  if (supabaseUrl && supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const restTables = ['studies', 'panelists', 'items', 'responses', 'response_history', 'email_logs'] as const;
      for (const table of restTables) {
        const rows = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
        if (rows.length > 0) {
          const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' });
          if (error) throw new Error(`[${table}] ${error.message}`);
        }
      }
      activeMode = 'supabase_https';
      connected = true;
      lastSyncedAt = new Date().toISOString();
      lastSyncError = null;
      return getDbSyncStatus();
    } catch (err) {
      lastSyncError = err instanceof Error ? err.message : String(err);
      connected = false;
    }
  }

  // 2. Try direct PostgreSQL TCP connection
  if (pgHost && pgPassword) {
    const client = new Client({
      host: pgHost,
      port: Number(process.env.PGPORT) || 5432,
      database: process.env.PGDATABASE || 'postgres',
      user: process.env.PGUSER || 'postgres',
      password: pgPassword,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 4000,
    });

    try {
      await client.connect();
      await client.query(POSTGRES_SCHEMA_DDL);

      for (const table of SYNC_TABLES) {
        const rows = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
        for (const row of rows) {
          const cols = Object.keys(row);
          const vals = cols.map((c) => row[c]);
          const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
          const updates = cols
            .filter((c) => c !== 'id')
            .map((c) => `${c} = EXCLUDED.${c}`)
            .join(', ');
          const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates}`;
          await client.query(sql, vals);
        }
      }

      activeMode = 'postgres_tcp';
      connected = true;
      lastSyncedAt = new Date().toISOString();
      lastSyncError = null;
      await client.end().catch(() => {});
      return getDbSyncStatus();
    } catch (err) {
      lastSyncError = err instanceof Error ? err.message : String(err);
      activeMode = 'sqlite_only';
      connected = false;
      await client.end().catch(() => {});
    }
  }

  return getDbSyncStatus();
}

export function triggerBackgroundSync() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    syncAllToSupabase().catch(() => {});
  }, 500);
}
