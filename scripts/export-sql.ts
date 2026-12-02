import fs from 'node:fs';
import path from 'node:path';
import { db } from '../server/db.ts';
import { seedIfEmpty } from '../server/seed.ts';
import { POSTGRES_SCHEMA_DDL, SYNC_TABLES } from '../server/supabaseSync.ts';

seedIfEmpty();

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  const s = String(val).replace(/'/g, "''");
  return `'${s}'`;
}

const outDir = path.resolve(process.cwd(), 'supabase');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const parts: string[] = [
  '-- ============================================================================',
  '-- Plataforma Delphilab — Esquema PostgreSQL y Respaldo Completo para Supabase',
  `-- Generado: ${new Date().toISOString()}`,
  '-- Pegar y ejecutar completo en Supabase Dashboard -> SQL Editor',
  '-- ============================================================================',
  '',
  POSTGRES_SCHEMA_DDL,
  '',
];

for (const table of SYNC_TABLES) {
  const rows = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
  parts.push(`-- Tabla: ${table} (${rows.length} registro(s))`);
  for (const row of rows) {
    const cols = Object.keys(row);
    const vals = cols.map((c) => sqlLiteral(row[c])).join(', ');
    const updates = cols
      .filter((c) => c !== 'id')
      .map((c) => `${c} = EXCLUDED.${c}`)
      .join(', ');
    parts.push(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET ${updates};`
    );
  }
  parts.push('');
}

const outPath = path.join(outDir, 'init_and_seed.sql');
fs.writeFileSync(outPath, parts.join('\n'), 'utf8');
console.log(`SQL export written to ${outPath}`);
