import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'delphilab-data')
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'delphi.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS studies (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    research_question TEXT NOT NULL,
    modality TEXT NOT NULL CHECK(modality IN ('traditional', 'realtime')),
    variant TEXT NOT NULL CHECK(variant IN ('classical', 'modified')),
    expert_criteria TEXT NOT NULL,
    target_panel_size INTEGER NOT NULL DEFAULT 12,
    max_rounds INTEGER NOT NULL DEFAULT 3,
    current_round INTEGER NOT NULL DEFAULT 1,
    round_status TEXT NOT NULL DEFAULT 'open' CHECK(round_status IN ('draft', 'open', 'closed', 'completed')),
    consensus_rule_type TEXT NOT NULL DEFAULT 'combined' CHECK(consensus_rule_type IN ('percentage_top2', 'iqr', 'combined')),
    consensus_threshold_pct REAL NOT NULL DEFAULT 75,
    consensus_max_iqr REAL NOT NULL DEFAULT 1.0,
    stopping_rule TEXT NOT NULL,
    scale_type TEXT NOT NULL DEFAULT 'likert5' CHECK(scale_type IN ('likert5', 'likert7')),
    scale_labels_json TEXT NOT NULL,
    deadline TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS panelists (
    id TEXT PRIMARY KEY,
    study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    anonymous_code TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    expertise_profile TEXT NOT NULL DEFAULT '',
    access_token TEXT NOT NULL UNIQUE,
    invited_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    round_introduced INTEGER NOT NULL DEFAULT 1,
    item_type TEXT NOT NULL DEFAULT 'rating' CHECK(item_type IN ('rating', 'open_ended', 'multiple_choice')),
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
    score REAL,
    text_response TEXT NOT NULL DEFAULT '',
    revision_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE(item_id, panelist_id, round)
  );

  CREATE TABLE IF NOT EXISTS response_history (
    id TEXT PRIMARY KEY,
    study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    panelist_id TEXT NOT NULL REFERENCES panelists(id) ON DELETE CASCADE,
    round INTEGER NOT NULL DEFAULT 1,
    score REAL,
    text_response TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
`);

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Migrate items table if it still has the old CHECK constraint without 'multiple_choice'
const itemsMeta = db
  .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'")
  .get() as { sql: string } | undefined;

if (itemsMeta && !itemsMeta.sql.includes('multiple_choice')) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN TRANSACTION;
    CREATE TABLE items_new (
      id TEXT PRIMARY KEY,
      study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
      round_introduced INTEGER NOT NULL DEFAULT 1,
      item_type TEXT NOT NULL DEFAULT 'rating' CHECK(item_type IN ('rating', 'open_ended', 'multiple_choice')),
      category TEXT NOT NULL DEFAULT 'General',
      prompt TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      pro_args TEXT NOT NULL DEFAULT '',
      contra_args TEXT NOT NULL DEFAULT '',
      options_json TEXT NOT NULL DEFAULT '[]',
      allow_multiple INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO items_new (id, study_id, round_introduced, item_type, category, prompt, description, sort_order, pro_args, contra_args)
    SELECT id, study_id, round_introduced, item_type, category, prompt, description, sort_order,
           COALESCE(pro_args, ''), COALESCE(contra_args, '')
    FROM items;
    DROP TABLE items;
    ALTER TABLE items_new RENAME TO items;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

export const DEFAULT_EMAIL_SUBJECT_TEMPLATE =
  'Invitación al Panel de Expertos Delphi: {{titulo_estudio}}';

export const DEFAULT_EMAIL_BODY_TEMPLATE =
  'Estimado/a {{nombre}},\n\nLe invitamos cordialmente a participar como experto/a en el estudio "{{titulo_estudio}}" ({{modalidad}}).\n\nSu participación es estrictamente anónima frente al resto del panel (su identificador asignado es {{codigo_anonimo}}).\n\nAcceda directamente a su cuestionario personalizado en el siguiente enlace:\n{{enlace_acceso}}\n\n(Código de acceso directo: {{token}})\nFecha límite estimada: {{fecha_limite}}\n\nMuchas gracias por su valiosa colaboración.\nEquipo Investigador — Plataforma Delphilab';

ensureColumn('studies', 'enable_multidim', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('studies', 'randomize_items', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('studies', 'framework_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn(
  'studies',
  'email_subject_template',
  `TEXT NOT NULL DEFAULT '${DEFAULT_EMAIL_SUBJECT_TEMPLATE.replace(/'/g, "''")}'`
);
ensureColumn(
  'studies',
  'email_body_template',
  `TEXT NOT NULL DEFAULT '${DEFAULT_EMAIL_BODY_TEMPLATE.replace(/'/g, "''")}'`
);

ensureColumn('panelists', 'stakeholder_group', "TEXT NOT NULL DEFAULT 'General'");
ensureColumn('panelists', 'years_experience', 'INTEGER NOT NULL DEFAULT 5');
ensureColumn('panelists', 'last_emailed_at', 'TEXT');
ensureColumn('panelists', 'email_count', 'INTEGER NOT NULL DEFAULT 0');

ensureColumn('items', 'pro_args', "TEXT NOT NULL DEFAULT ''");
ensureColumn('items', 'contra_args', "TEXT NOT NULL DEFAULT ''");
ensureColumn('items', 'options_json', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('items', 'allow_multiple', 'INTEGER NOT NULL DEFAULT 0');

ensureColumn('responses', 'desirability', 'REAL');
ensureColumn('responses', 'impact', 'REAL');
ensureColumn('responses', 'confidence', 'REAL');
ensureColumn('responses', 'text_contra', "TEXT NOT NULL DEFAULT ''");
ensureColumn('responses', 'selected_options_json', "TEXT NOT NULL DEFAULT '[]'");

ensureColumn('response_history', 'desirability', 'REAL');
ensureColumn('response_history', 'impact', 'REAL');
ensureColumn('response_history', 'confidence', 'REAL');
ensureColumn('response_history', 'text_contra', "TEXT NOT NULL DEFAULT ''");
ensureColumn('response_history', 'selected_options_json', "TEXT NOT NULL DEFAULT '[]'");

db.exec(`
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
`);
