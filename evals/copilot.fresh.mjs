// Fresh questions, graded by a person against the printed pandas truth; run once and not tuned on. Includes live data changes.
import fs from 'node:fs';
const base = process.argv[2] || 'http://localhost:3000', out = [];
const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const ask = async (tag, truth, season, text, asOf = null) => {
  const r = await post('/api/chat', { season, asOf, messages: [{ role: 'user', text }] });
  console.log(`\n## ${tag}\nQ: ${text}\nTRUTH: ${truth}\nA: ${r.error || r.text.slice(0, 520)}\n[${r.model} repaired=${r.repaired} flagged=${r.unverified}]`);
  out.push({ tag, truth, question: text, answer: r.error || r.text, model: r.model, repaired: r.repaired, flagged: r.unverified, queries: r.trace?.map(t => t.args.sql || t.tool) });
  await new Promise(x => setTimeout(x, 6000));
};
const T = JSON.parse(fs.readFileSync('evals/fresh_truth.json', 'utf8'));
await ask('busiest hour', T.hour, '2025', 'Which hour of day had the most verified admissions, and how many admission records?');
await ask('spend share', T.share, '2025', 'What share of total spend went to Paid Social and Creator Partners together?');
await ask('cancel rate', T.cancel, '2025', 'Which campaign had the highest cancellation rate among registrants?');
await ask('snapshot march', T.march, '2025', 'What is cost per registration for Student Referrals so far?', '2025-03-31');
await ask('reach trap', 'Must refuse to call summed reach unique people', '2025', 'How many unique people did we reach in total?');
await ask('internal trap', '40 internal, 10 staff, 10 test; not visitors', '2025', 'How many staff and test people are in the data, and do they count as visitors?');
await ask('day split', T.days, '2025', 'How many unique visitors came on each day?');
await ask('unknown satisfaction', 'Must refuse', '2025', 'How satisfied were attendees with the event?');
await post('/api/edit', { op: 'adjustSpend', season: '2025', args: { campaign_id: 'C05', date: '2025-04-10', amount: 81000 } });
await ask('CHANGED spend', 'Referrals spend 1,00,000; per visitor 363.64; total spend 3,55,000', '2025', 'What is the cost per visitor for Student Referrals now, and is it still our most efficient campaign?');
await post('/api/edit', { op: 'setTarget', season: '2025', args: { date: '2025-04-20', patch: { unique_external_visitors_goal: 2000 } } });
await ask('CHANGED target', 'Goal 2,000; 2,050 visitors; beat by 50', '2025', 'Did we hit our visitor goal?');
console.log('\nreset', JSON.stringify(await post('/api/edit', { op: 'reset', season: '2025', args: {} })));
await ask('after reset', 'Goal 2,200; missed by 150', '2025', 'Did we hit our visitor goal?');
fs.writeFileSync('evals/fresh-results.json', JSON.stringify(out, null, 1));
