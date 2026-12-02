import { seedIfEmpty } from '../server/seed.ts';
import { syncAllToSupabase } from '../server/supabaseSync.ts';

seedIfEmpty();

syncAllToSupabase().then((status) => {
  console.log(JSON.stringify(status, null, 2));
  process.exit(status.connected ? 0 : 1);
});
