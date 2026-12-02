import fs from 'node:fs';
import path from 'node:path';
import { db } from '../server/db.ts';

const tables = ['studies', 'panelists', 'items', 'responses', 'response_history'] as const;
const snapshot: Record<string, Array<Record<string, unknown>>> = {};

for (const table of tables) {
  snapshot[table] = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
}

const outPath = path.resolve(process.cwd(), 'server', 'snapshotData.ts');
const content = `// Auto-generated snapshot from local SQLite for Vercel initialization\nexport const SNAPSHOT_DATA = ${JSON.stringify(
  snapshot,
  null,
  2
)};\n`;

fs.writeFileSync(outPath, content, 'utf8');
console.log(
  `Snapshot exported to ${outPath}: studies=${snapshot.studies.length}, panelists=${snapshot.panelists.length}, items=${snapshot.items.length}, responses=${snapshot.responses.length}`
);
