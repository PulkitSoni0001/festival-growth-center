// Open-ended decision questions, phrased loosely as a person would. Read the answers; also reports errors and slow replies.
import fs from 'node:fs';
const base = process.argv[2] || 'http://localhost:3000', out = [];
const Q = [
  ['2027', 'I want to get a promotional shout-out from a very big creator around the student space, and I need to spend 2 lakhs of the budget on it. Should I do it or not?'],
  ['2027', 'Should I invest 2 lakhs in marketing?'],
  ['2027', 'hi'],
  ['2027', 'We got 50k extra from a sponsor, where should it go?'],
  ['2027', 'Should we hire a celebrity for 10 lakh?'],
  ['2027', 'Is it worth putting 1 lakh more into college block passes?'],
  ['2027', 'Our budget got cut by 3 lakh. What do we cut first?'],
  ['2027', 'What would you do this week if you were me?'],
  ['2027', 'Can we reach 8700 visitors?'],
  ['2027', 'Who on my team is behind?'],
  ['2025', 'Should we have spent more on Instagram ads?'],
  ['2025', 'What went wrong in 2025?'],
];
for (const [season, text] of Q) {
  const t = Date.now();
  const r = await fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ season, messages: [{ role: 'user', text }] }) }).then(r => r.json()).catch(e => ({ error: e.message }));
  const s = ((Date.now() - t) / 1000).toFixed(1);
  console.log(`\n## [${season}] ${text}\n${s}s ${r.error ? 'ERROR ' + r.error : `${r.trace.length} queries [${r.trace.map(x => x.tool + (x.error ? '!' : ''))}] flagged=${r.unverified} proposals=${r.proposals.length}`}\n${(r.text || '').slice(0, 900)}`);
  out.push({ season, question: text, seconds: +s, error: r.error, answer: r.text, tools: r.trace?.map(x => x.tool), flagged: r.unverified });
  await new Promise(x => setTimeout(x, 5000));
}
fs.writeFileSync('evals/decide-results.json', JSON.stringify(out, null, 1));
console.log('\nerrors', out.filter(x => x.error).length, 'of', out.length, '| slowest', Math.max(...out.map(x => x.seconds)), 's');
