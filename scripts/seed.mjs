import fs from 'node:fs';
import { db } from '../lib/db.mjs';
try { process.loadEnvFile('.env.local'); } catch {}
const d = await db(), t0 = Date.now();
await d.exec(fs.readFileSync('supabase/schema.sql', 'utf8'));
await d.exec(fs.readFileSync('supabase/metrics.sql', 'utf8'));
await d.exec(fs.readFileSync('supabase/views_extra.sql', 'utf8'));
for (const t of ['targets', 'campaigns', 'daily_marketing', 'people', 'interactions', 'registrations', 'registration_history', 'checkins']) {
  const rows = JSON.parse(fs.readFileSync(`data/seed/${t}.json`, 'utf8'));
  const cols = Object.keys(rows[0]).join(',');
  for (let i = 0; i < rows.length; i += 2000)
    await d.q(`insert into raw.${t}(${cols}) select ${cols} from json_populate_recordset(null::raw.${t},$1::json)`, [JSON.stringify(rows.slice(i, i + 2000))]);
  await d.q(`insert into app.${t} select * from raw.${t}`);
  console.log(t, rows.length);
}
for (const r of JSON.parse(fs.readFileSync('data/seed/tasks.json', 'utf8')))
  await d.q('insert into app.tasks(season,title,campaign_id,owner_name,due_date,status,priority,source) values($1,$2,$3,$4,$5,$6,$7,$8)', [r.season, r.title, r.campaign_id, r.owner_name, r.due_date, r.status, r.priority, r.source]);
await d.exec('analyze');
console.log('seeded in', Date.now() - t0, 'ms on', process.env.DATABASE_URL ? 'DATABASE_URL' : 'local PGlite');
await d.end();
