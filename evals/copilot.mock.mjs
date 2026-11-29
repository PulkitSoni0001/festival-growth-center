// Tests the copilot loop, tools, confirmation gate and number check with a scripted model (no API key needed).
import { chat } from '../lib/copilot.mjs';
import { q } from '../lib/db.mjs';
import { edit } from '../lib/edits.mjs';
try { process.loadEnvFile('.env.local'); } catch {}
let ok = 0, bad = 0; const t = (n, c) => { if (c) ok++; else { bad++; console.log('FAIL', n); } };
const call = (name, args) => ({ data: { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name, args } }] } }] }, model: 'mock' });
const say = text => ({ data: { candidates: [{ content: { role: 'model', parts: [{ text }] } }] }, model: 'mock' });
const script = (...s) => { let i = 0; return async () => s[Math.min(i++, s.length - 1)]; };
const M = [{ role: 'user', text: 'test' }];
let r = await chat({ season: '2025', messages: M }, script(call('run_sql', { sql: 'select visitors from v.totals' }), say('There were 2,050 visitors.')));
t('sql reaches answer', r.trace[0].result.includes('2050') && r.unverified.length === 0 && r.grounded);
r = await chat({ season: '2025', messages: M }, script(call('run_sql', { sql: 'select visitors from v.totals' }), say('There were 2,999 visitors.'), say('There were 2,999 visitors.')));
t('invented number triggers a correction, then is flagged', r.repaired && r.unverified.includes('2,999'));
r = await chat({ season: '2025', messages: M }, script(call('run_sql', { sql: 'select visitors from v.totals' }), say('There were 20,500 visitors.'), say('There were 2,050 visitors.')));
t('self-correction fixes a wrong figure', r.repaired && r.unverified.length === 0 && r.text.includes('2,050'));
r = await chat({ season: '2025', messages: M }, script(call('run_sql', { sql: 'delete from app.tasks' }), say('That is not possible.')));
t('write SQL refused and reported', !!r.trace[0].error && !r.grounded);
const n0 = (await q('select count(*) n from app.tasks'))[0].n;
r = await chat({ season: '2027', messages: M }, script(call('propose_action', { type: 'create_task', title: 'Try squads of 3', campaign_id: 'N02', owner_name: 'Dev Malhotra', due_date: '2027-01-15', rationale: 'r' }), say('Proposed.')));
t('proposal made, nothing written', r.proposals.length === 1 && (await q('select count(*) n from app.tasks'))[0].n === n0);
const p = r.proposals[0]; await edit(p.op, p.season, p.args, 'copilot-confirmed');
t('confirm writes the task', (await q('select count(*) n from app.tasks'))[0].n === n0 + 1);
await q("delete from app.tasks where title='Try squads of 3'");
r = await chat({ season: '2027', messages: M }, script(call('propose_action', { type: 'move_budget', from_campaign_id: 'N08', to_campaign_id: 'N01', amount: 49000, rationale: 'r' }), say('Cannot.')));
t('impossible budget move rejected', !!r.trace[0].error && !r.proposals.length);
r = await chat({ season: '2025', asOf: '2025-03-14', messages: M }, script(call('get_snapshot', {}), say('ok')));
t('as-of respected', JSON.parse(r.trace[0].result.slice(0, r.trace[0].result.indexOf(',"totals"')) + '}').as_of === '2025-03-14');
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
