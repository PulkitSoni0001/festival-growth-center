// SQL metric layer vs independent pandas, plus safety of the read-only copilot role.
import fs from 'node:fs';
import { q, tx, db } from '../lib/db.mjs';
try { process.loadEnvFile('.env.local'); } catch {}
const exp = JSON.parse(fs.readFileSync('evals/expected.json', 'utf8'));
let pass = 0, fail = 0;
const eq = (n, a, b) => { if (Number(a) === Number(b)) pass++; else { fail++; console.log('FAIL', n, 'got', a, 'expected', b); } };
for (const [d, e] of Object.entries(exp)) {
  const [t] = await q('select * from fn.totals($1,$2)', ['2025', d]);
  for (const k of ['spend', 'leads', 'external_people', 'registered', 'confirmed', 'cancelled', 'waitlisted', 'visitors']) eq(`${d} ${k}`, t[k], e[k]);
  for (const c of await q('select * from fn.campaign_base($1,$2)', ['2025', d]))
    for (const k of ['spend', 'leads', 'registered', 'confirmed', 'visitors']) eq(`${d} ${c.campaign_id} ${k}`, c[k], e.campaigns[c.campaign_id][k]);
}
const ro = sql => tx(async r => {
  await r("select set_config('app.season','2025',true),set_config('app.as_of','2025-04-20',true)");
  await r('set transaction read only'); await r('set local role copilot_ro');
  return r(sql);
});
eq('view visitors', (await ro('select count(*) n from v.visitors'))[0].n, 2050);
const denied = async (n, s) => { try { await ro(s); fail++; console.log('FAIL not blocked', n); } catch { pass++; } };
await denied('base table', 'select * from app.tasks limit 1');
await denied('raw table', 'select * from raw.people limit 1');
await denied('write', "insert into app.tasks(season,title) values('2025','x')");
await denied('two statements', 'select 1; delete from app.tasks');
await denied('drop', 'drop table app.tasks');
console.log(`${pass} passed, ${fail} failed`);
await (await db()).end();
process.exit(fail ? 1 : 0);
