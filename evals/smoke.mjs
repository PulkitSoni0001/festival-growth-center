// End-to-end data test: edits change analytics, reset restores, guards hold.
import { snapshot, simulate, optimise, readSql, curve } from '../lib/metrics.mjs';
import { edit } from '../lib/edits.mjs';
try { process.loadEnvFile('.env.local'); } catch {}
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log('FAIL', n); } };
const thrown = async (n, f) => { try { await f(); t(n, false); } catch { t(n, true); } };
if (process.argv.includes('-v')) for (const [s, d] of [['2025', null], ['2025', '2025-03-31'], ['2027', null]]) {
  const x = await snapshot(s, d);
  console.log(s, x.as_of, x.phase, JSON.stringify(x.forecast), JSON.stringify(x.capacity));
  for (const c of x.campaigns) console.log(' ', c.campaign_id, c.campaign_name, c.spend, c.leads, c.registered, c.confirmed, c.visitors, c.cost_per_visitor, c.target_ratio, c.verdict, JSON.stringify(c.bottleneck), c.forecast);
}
const b = (await snapshot('2025')).totals;
await edit('adjustSpend', '2025', { campaign_id: 'C02', date: '2025-04-01', amount: 50000 });
await edit('batch', '2025', { campaign_id: 'C05', date: '2025-04-01', leads: 100, registered: 90, confirmed: 80, attended: 70 });
const a = (await snapshot('2025')).totals;
t('spend +50000', a.spend - b.spend === 50000); t('visitors +70', a.visitors - b.visitors === 70); t('leads +100', a.leads - b.leads === 100); t('registered +90', a.registered - b.registered === 90);
const before = (await snapshot('2025', '2025-03-31')).totals; t('earlier snapshot unaffected by later edits', before.spend === 248150 && before.registered === 2337);
await edit('setStatus', '2025', { registration_id: 'R0001', status: 'cancelled', date: '2025-04-11' });
t('status edit', (await snapshot('2025')).totals.confirmed === a.confirmed - 1);
await edit('setTarget', '2025', { date: '2025-04-20', patch: { unique_external_visitors_goal: 1500 } });
t('target edit', (await snapshot('2025')).totals.visitor_goal === 1500);
await edit('reset', '2025', {});
const z = (await snapshot('2025')).totals; t('reset', z.spend === 274000 && z.visitors === 2050 && z.visitor_goal === 2200 && z.confirmed === 2500);
await thrown('bad table', () => edit('update', '2025', { table: 'tasks', id: 1, patch: {} }));
await thrown('overspend cut', () => edit('moveBudget', '2027', { from_campaign_id: 'N08', to_campaign_id: 'N01', amount: 49000 }));
await thrown('thresholds order', () => edit('settings', '2027', { patch: { scale_ratio: 5 } }));
await thrown('funnel order', () => edit('batch', '2027', { campaign_id: 'N01', date: '2027-01-10', leads: 5, registered: 9 }));
await thrown('sql write', () => readSql('2025', null, 'delete from v.tasks'));
await thrown('sql guc escape', () => readSql('2025', null, "select set_config('role','postgres',true)"));
t('no leak: 2025 pre-event snapshot has no visitors', (await snapshot('2025', '2025-03-31')).totals.visitors === 0);
const sim = await simulate('2027', null, [{ campaign_id: 'N08', delta_inr: -5000 }, { campaign_id: 'N01', delta_inr: 5000 }]);
t('simulate balanced', sim.net_budget_change === 0 && sim.errors.length === 0);
const op = await optimise('2027', null); t('optimiser feasible', !op.infeasible);
if (process.argv.includes('-v')) console.log(JSON.stringify(sim), JSON.stringify(op));
t('curve', (await curve('2025')).length === 91);
console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
