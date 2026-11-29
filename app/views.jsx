'use client';
import { useEffect, useState } from 'react';
const n = x => (x == null ? '–' : Math.round(x).toLocaleString('en-IN')), inr = x => (x == null ? '–' : (x < 0 ? '−₹' : '₹') + Math.abs(Math.round(x)).toLocaleString('en-IN')), pc = x => (x == null ? '–' : (x * 100).toFixed(1) + '%');
const LABEL = { scale: '▲ Scale', hold: '● Hold', change: '◆ Change', stop: '■ Stop', measure: '○ Measure', insufficient: '… Too little data' };
const Pill = ({ v }) => <span className={'pill ' + v}>{LABEL[v]}</span>;
const Tile = ({ label, value, small, frac }) => <div className="tile"><span>{label}</span><b>{value}</b><small>{small}</small>{frac != null && <div className="meter"><i style={{ width: Math.min(100, frac * 100) + '%' }} /></div>}</div>;
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json()).catch(e => ({ error: e.message }));

function Line({ data, goal }) {
  const [h, setH] = useState(null);
  if (data.length < 2) return <p>Not enough days yet.</p>;
  const W = 720, H = 200, P = 44, max = Math.max(goal || 0, ...data.map(d => d.registered)) || 1;
  const x = i => P + i * (W - P - 10) / (data.length - 1), y = v => H - 24 - v * (H - 44) / max;
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.registered).toFixed(1)}`).join('');
  return <><svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Cumulative registrations, ${n(data.at(-1).registered)} at ${data.at(-1).d}`} onMouseLeave={() => setH(null)} onMouseMove={e => { const b = e.currentTarget.getBoundingClientRect(); const i = Math.round(((e.clientX - b.left) / b.width * W - P) / ((W - P - 10) / (data.length - 1))); setH(i >= 0 && i < data.length ? { i, cx: e.clientX, cy: e.clientY } : null); }}>
    {[0, .5, 1].map(f => <g key={f}><line x1={P} x2={W - 10} y1={y(max * f)} y2={y(max * f)} stroke="#e8ebf0" /><text x={P - 6} y={y(max * f) + 4} textAnchor="end" fontSize="11" fill="#7a8494">{n(max * f)}</text></g>)}
    {goal && <g><line x1={P} x2={W - 10} y1={y(goal)} y2={y(goal)} stroke="#4c5563" strokeDasharray="4 4" /><text x={W - 12} y={y(goal) + 14} textAnchor="end" fontSize="11" fill="#4c5563">Registration goal {n(goal)}</text></g>}
    <path d={path} fill="none" stroke="#2a78d6" strokeWidth="2" />
    {h && <><line x1={x(h.i)} x2={x(h.i)} y1={12} y2={H - 24} stroke="#b7c0cd" /><circle cx={x(h.i)} cy={y(data[h.i].registered)} r="4.5" fill="#2a78d6" stroke="#fff" strokeWidth="2" /></>}
    <text x={P} y={H - 6} fontSize="11" fill="#7a8494">{data[0].d}</text><text x={W - 10} y={H - 6} textAnchor="end" fontSize="11" fill="#7a8494">{data.at(-1).d}</text></svg>
    {h && <div className="tip" style={{ left: h.cx + 12, top: h.cy + 12 }}>{data[h.i].d}<br />{n(data[h.i].registered)} registered · {inr(data[h.i].spend)} spent</div>}</>;
}

export function Overview({ s, line, tasks, setTab, askBot }) {
  const t = s.totals, f = s.forecast, post_ = s.phase === 'post';
  const gap = t.visitor_goal == null ? null : t.visitor_goal - f.visitors;
  const stages = [['Campaign leads', t.leads, null, t.people_goal], ['Registered', t.registered, t.leads, t.registration_goal], ['Confirmed (latest)', t.confirmed, t.registered], ...(s.phase === 'pre' ? [['Forecast visitors', f.visitors, null, t.visitor_goal]] : [['Attended, registered', t.registered_visitors, t.confirmed], ['All visitors (+ walk-ins)', t.visitors, null, t.visitor_goal]])];
  const mx = Math.max(...stages.map(x => x[1]), 1);
  const worst = s.campaigns.filter(c => c.bottleneck).sort((a, b) => b.bottleneck.visitors_at_stake - a.bottleneck.visitors_at_stake)[0];
  const late = tasks.filter(x => x.status !== 'done' && x.due_date && x.due_date < s.as_of);
  const reach = s.campaigns.reduce((a, c) => ({ i: a.i + c.impressions, c: a.c + c.clicks, s: a.s + c.sessions }), { i: 0, c: 0, s: 0 });
  return <>
    <div className="tiles">
      <Tile label={post_ ? 'Verified visitors' : 'Forecast visitors'} value={n(f.visitors)} small={post_ ? `Goal ${n(t.visitor_goal)} · ${pc(t.visitor_goal ? f.visitors / t.visitor_goal : null)} reached` : `Range ${n(f.low)}–${n(f.high)} · goal ${n(t.visitor_goal)}`} frac={t.visitor_goal ? f.visitors / t.visitor_goal : null} />
      <Tile label="Registered" value={n(t.registered)} small={`Goal ${n(t.registration_goal)} · ${pc(s.elapsed)} of time gone`} frac={t.registration_goal ? t.registered / t.registration_goal : null} />
      <Tile label="Campaign leads" value={n(t.leads)} small={`Goal ${n(t.people_goal)} · +${n(t.external_people - t.leads)} walk-ins`} frac={t.people_goal ? t.leads / t.people_goal : null} />
      <Tile label="Spend (net)" value={inr(t.spend)} small={`Budget ${inr(t.budget)} · left ${inr(t.budget_left)}`} frac={t.budget ? t.spend / t.budget : null} />
      <Tile label={post_ ? 'Cost per visitor' : 'Target cost per visitor'} value={inr(post_ ? t.cost_per_visitor : t.target_cost_per_visitor)} small={post_ ? `Target ${inr(t.target_cost_per_visitor)}` : 'Budget ÷ visitor goal'} />
    </div>
    <div className="card"><h2>What needs attention</h2>
      <ul>
        {gap > 0 ? <li><b>{post_ ? 'Missed' : 'Forecast to miss'} the visitor goal by {n(gap)}</b>{!post_ && ` at current pace. Best case in range: ${n(f.high)}.`}</li> : gap != null && <li><b>Goal {post_ ? 'met' : 'on track'}</b>, ahead by {n(-gap)}.</li>}
        {worst && <li><b>Biggest bottleneck:</b> {worst.campaign_name}, {worst.bottleneck.stage} at {pc(worst.bottleneck.rate)} vs {pc(worst.bottleneck.reference)} ({worst.bottleneck.reference_name}). About {worst.bottleneck.visitors_at_stake} visitors at stake. <button onClick={() => askBot(`Diagnose ${worst.campaign_name}: why is ${worst.bottleneck.stage} low, what is evidence vs assumption, and propose one task to fix it.`)}>Ask analyst</button></li>}
        {post_ && t.no_shows_confirmed > 0 && <li><b>{n(t.no_shows_confirmed)} confirmed people did not attend</b> ({pc(1 - t.confirmed_attended / t.confirmed)}).</li>}
        {['stop', 'scale'].map(v => { const x = s.campaigns.filter(c => c.verdict === v); return x.length > 0 && <li key={v}><Pill v={v} /> {x.map(c => c.campaign_name).join(', ')} <button onClick={() => setTab('decide')}>Decide</button></li>; })}
        {late.length > 0 && <li><b>{late.length} overdue task{late.length > 1 ? 's' : ''}</b> <button onClick={() => setTab('execute')}>Open</button></li>}
        {s.capacity && <li>Capacity: forecast uses {pc(s.capacity.used_by_forecast)} of {n(s.capacity.max_unique)} unique visitors (assumed {n(s.capacity.daily)}/day).</li>}
      </ul></div>
    <div className="card"><h2>Growth funnel</h2><p className="sub">Distinct people. Awareness is anonymous events, not people: {n(reach.i)} impressions → {n(reach.c)} clicks → {n(reach.s)} sessions.</p>
      <div className="fun">{stages.map(([l, v, p, g]) => [<div key={l}>{l}</div>, <div key={l + 'b'} title={`${l}: ${n(v)}`}><div className="bar" style={{ width: v / mx * 100 + '%' }} /></div>, <div key={l + 'r'} className="r"><b>{n(v)}</b>{p ? ` · ${pc(v / p)}` : ''}{g ? ` · goal ${n(g)}` : ''}</div>])}</div></div>
    <div className="card"><h2>Cumulative registrations</h2><Line data={line} goal={t.registration_goal} /><p className="sub" style={{ margin: '8px 0 0' }}><b>Forecast method:</b> {f.method}</p></div>
  </>;
}

export function Campaigns({ s, edit, askBot }) {
  const [open, setOpen] = useState(null), [k, setK] = useState('cost_per_visitor'), [nw, setNw] = useState({});
  const rows = [...s.campaigns].sort((a, b) => (a[k] ?? 1e9) - (b[k] ?? 1e9)), c = s.campaigns.find(x => x.campaign_id === open);
  const total = { r: s.campaigns.reduce((a, x) => a + x.registered, 0) };
  return <>
    <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h2>Campaign performance</h2><label>Sort by <select value={k} onChange={e => setK(e.target.value)}><option value="cost_per_visitor">Cost per visitor</option><option value="showup">Show-up</option><option value="spend">Spend</option><option value="registered">Registered</option></select></label></div>
      <p className="sub">First-touch attribution, observational. Pre-event cost per visitor = spend ÷ (confirmed × show-up benchmark). Select a row for details.</p>
      <div className="scroll"><table><thead><tr><th>Campaign</th><th>Verdict</th><th className="n">Spend / budget</th><th className="n">Leads</th><th className="n">Registered</th><th className="n">Lead→reg</th><th className="n">Confirmed</th><th className="n">Show-up</th><th className="n">{s.phase === 'post' ? 'Visitors' : 'Forecast'}</th><th className="n">₹/reg</th><th className="n">₹/visitor</th></tr></thead>
        <tbody>{rows.map(x => <tr key={x.campaign_id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setOpen(x.campaign_id)} onClick={() => setOpen(x.campaign_id)}><td><b>{x.campaign_name}</b>{x.status !== 'active' && s.season === '2027' ? ` (${x.status})` : ''}<br /><small style={{ color: 'var(--mute)' }}>{x.owner_name}{x.bet ? ` · Bet ${x.bet}` : ''}</small></td><td><Pill v={x.verdict} /></td><td className="n">{inr(x.spend)}{x.budget_inr ? ` / ${n(x.budget_inr)}` : ''}</td><td className="n">{n(x.leads)}</td><td className="n">{n(x.registered)}</td><td className="n">{pc(x.lead_to_reg)}</td><td className="n">{n(x.confirmed)}</td><td className="n">{pc(x.showup)}</td><td className="n">{n(s.phase === 'post' ? x.visitors : x.forecast)}</td><td className="n">{inr(x.cost_per_reg)}</td><td className="n"><b>{inr(x.cost_per_visitor)}</b></td></tr>)}</tbody></table></div></div>
    {c && <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h2>{c.campaign_name}</h2><button onClick={() => setOpen(null)}>Close</button></div>
      <p><Pill v={c.verdict} /> {c.why}</p><p><b>Bottleneck:</b> {c.bottleneck ? `${c.bottleneck.stage} ${pc(c.bottleneck.rate)} vs ${pc(c.bottleneck.reference)} (${c.bottleneck.reference_name}); ≈${c.bottleneck.visitors_at_stake} visitors at stake if matched.` : 'None below reference.'}</p>
      <p><b>Show-up basis:</b> {c.showup_source}. <b>Share of registrations:</b> {pc(total.r ? c.registered / total.r : null)}.</p>
      <h3>What changed: last 14 days vs the 14 before</h3><div className="scroll"><table><thead><tr><th /><th className="n">Leads</th><th className="n">Registered</th><th className="n">Spend</th><th className="n">₹/reg</th></tr></thead><tbody>{[['Last 14 days', c.last14], ['Previous 14', c.prev14]].map(([l, w]) => <tr key={l}><td>{l}</td><td className="n">{n(w.leads)}</td><td className="n">{n(w.registered)}</td><td className="n">{inr(w.spend)}</td><td className="n">{inr(w.registered ? w.spend / w.registered : null)}</td></tr>)}</tbody></table></div>
      <h3>Manage</h3><div className="row">
        <label>Owner<input key={c.campaign_id + 'o'} defaultValue={c.owner_name} onBlur={e => e.target.value !== c.owner_name && edit('update', { table: 'campaigns', id: c.campaign_id, patch: { owner_name: e.target.value } })} /></label>
        <label>Budget ₹<input key={c.campaign_id + 'b' + c.budget_inr} type="number" min="0" defaultValue={c.budget_inr ?? ''} onBlur={e => +e.target.value !== (c.budget_inr ?? 0) && edit('update', { table: 'campaigns', id: c.campaign_id, patch: { budget_inr: e.target.value } })} /></label>
        <label>Status<select value={c.status} onChange={e => edit('setCampaignStatus', { campaign_id: c.campaign_id, status: e.target.value })}>{['active', 'paused', 'ended'].map(x => <option key={x}>{x}</option>)}</select></label>
        <button onClick={() => askBot(`Diagnose ${c.campaign_name} (${c.campaign_id}): what is driving its performance, what is evidence vs assumption, and what should we do?`)}>Ask analyst</button></div>
      <Quick c={c} s={s} edit={edit} /></div>}
    <div className="card"><h2>New campaign</h2><form className="row" onSubmit={async e => { e.preventDefault(); if (!(await edit('createCampaign', nw)).error) setNw({}); }}>
      {[['campaign_name', 'Name'], ['channel', 'Channel'], ['owner_name', 'Owner'], ['budget_inr', 'Budget ₹', 'number'], ['benchmark_showup', 'Show-up assumption (0–1)', 'number']].map(([f, l, ty]) => <label key={f}>{l}<input required={f === 'campaign_name'} type={ty || 'text'} step="any" min="0" value={nw[f] || ''} onChange={e => setNw({ ...nw, [f]: e.target.value })} /></label>)}<button className="p">Add</button></form></div>
  </>;
}
function Quick({ c, s, edit }) {
  const [a, setA] = useState(''), [b, setB] = useState({ leads: '', registered: '', confirmed: '', attended: '' });
  return <><h3>Log new results (dated {s.as_of})</h3><div className="row"><label>Spend ₹ (− for credit)<input type="number" value={a} onChange={e => setA(e.target.value)} /></label><button disabled={!a} onClick={async () => { if (!(await edit('adjustSpend', { campaign_id: c.campaign_id, date: s.as_of, amount: +a })).error) setA(''); }}>Post spend</button>
    {Object.keys(b).map(k => <label key={k}>{k}<input type="number" min="0" style={{ width: 90 }} value={b[k]} onChange={e => setB({ ...b, [k]: e.target.value })} /></label>)}<button disabled={!b.leads} onClick={async () => { if (!(await edit('batch', { campaign_id: c.campaign_id, date: s.as_of, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, +v || 0])) })).error) setB({ leads: '', registered: '', confirmed: '', attended: '' }); }}>Add people</button></div></>;
}

export function Decide({ s, season, edit, askBot }) {
  const [moves, setMoves] = useState({}), [c, setC] = useState({ budget: '', daily_capacity: '', beta: .7 }), [res, setRes] = useState(null), [opt, setOpt] = useState(null), [th, setTh] = useState(null), [tg, setTg] = useState({});
  const st = s.settings, T = th || { scale_ratio: st.scale_ratio, change_ratio: st.change_ratio, stop_ratio: st.stop_ratio, min_sample: st.min_sample, daily_capacity: st.daily_capacity ?? '' };
  const cons = () => ({ ...(c.budget ? { budget: +c.budget } : {}), ...(c.daily_capacity ? { daily_capacity: +c.daily_capacity } : {}), beta: +c.beta });
  const run = async () => setRes(await post('/api/plan', { season, asOf: s.as_of, moves: Object.entries(moves).filter(([, v]) => +v).map(([campaign_id, v]) => ({ campaign_id, delta_inr: +v })), ...cons() }));
  const rank = [...s.campaigns].sort((a, b) => (a.target_ratio ?? 99) - (b.target_ratio ?? 99));
  return <>
    <div className="card"><h2>Scale, change or stop</h2><p className="sub">Ranked by cost per visitor against target. Thresholds below are editable and drive every verdict and the analyst.</p><div className="scroll"><table><thead><tr><th>#</th><th>Campaign</th><th>Verdict</th><th className="n">× target</th><th>Why</th><th>What limits it</th><th /></tr></thead><tbody>{rank.map((x, i) => <tr key={x.campaign_id}><td>{i + 1}</td><td><b>{x.campaign_name}</b></td><td><Pill v={x.verdict} /></td><td className="n">{x.target_ratio ?? '–'}</td><td>{x.why}</td><td>{x.bottleneck ? `${x.bottleneck.stage}: ${x.bottleneck.visitors_at_stake} visitors` : '–'}</td><td><button onClick={() => edit('createTask', { title: `${x.verdict === 'scale' ? 'Scale' : x.verdict === 'stop' ? 'Stop or redesign' : 'Review'} ${x.campaign_name}`, campaign_id: x.campaign_id, owner_name: x.owner_name, priority: x.verdict === 'stop' ? 'high' : 'medium', rationale: x.why })}>Make task</button></td></tr>)}</tbody></table></div></div>
    <div className="card"><h2>What-if: move money or change constraints</h2><p className="sub">Model: visitors × ((plan+Δ)/plan)^β. β is an assumption, not measured. Simulating saves nothing.</p>
      <div className="row">{s.campaigns.filter(x => x.spend > 0 && x.channel !== 'commitment').map(x => <label key={x.campaign_id}>{x.campaign_name} Δ₹<input type="number" step="1000" style={{ width: 130 }} value={moves[x.campaign_id] || ''} onChange={e => setMoves({ ...moves, [x.campaign_id]: e.target.value })} /></label>)}</div>
      <div className="row" style={{ marginTop: 10 }}><label>Total budget ₹<input type="number" placeholder={s.totals.budget ?? ''} value={c.budget} onChange={e => setC({ ...c, budget: e.target.value })} /></label><label>Daily capacity<input type="number" placeholder={st.daily_capacity ?? 'not set'} value={c.daily_capacity} onChange={e => setC({ ...c, daily_capacity: e.target.value })} /></label><label>β (0.1–1)<input type="number" step=".05" min=".1" max="1" value={c.beta} onChange={e => setC({ ...c, beta: e.target.value })} /></label><button className="p" onClick={run}>Simulate</button>{season === '2027' && <button onClick={async () => setOpt(await post('/api/plan', { kind: 'optimise', season, asOf: s.as_of, ...cons() }))}>Suggest allocation</button>}<button onClick={() => { setMoves({}); setRes(null); setOpt(null); }}>Clear</button></div>
      {res && (res.error ? <p className="note err">{res.error}</p> : <div className="note info" style={{ marginTop: 12 }}><b>Forecast {n(res.forecast_before)} → {n(res.forecast_after)} visitors</b> ({res.modelled_visitor_change >= 0 ? '+' : ''}{res.modelled_visitor_change}). Planned budget {inr(res.planned_budget_after)} of {inr(res.budget_limit)}{res.over_budget && <b> ■ over budget</b>}{res.over_capacity && <b> ■ over capacity ({n(res.max_unique_visitors)})</b>}. {res.errors.join(' ')} <br />{res.caveat}</div>)}
      {opt && (opt.error ? <p className="note err">{opt.error}</p> : <><h3>Suggested budgets {opt.infeasible && '(infeasible: already committed above this budget)'}</h3><div className="scroll"><table><thead><tr><th>Campaign</th><th className="n">Spent</th><th className="n">Now</th><th className="n">Suggested</th><th className="n">Change</th><th>Verdict</th><th /></tr></thead><tbody>{opt.rows.map(r => <tr key={r.campaign_id}><td>{r.campaign}</td><td className="n">{inr(r.spent)}</td><td className="n">{inr(r.current_budget)}</td><td className="n">{inr(r.suggested_budget)}</td><td className="n">{inr(r.change)}</td><td><Pill v={r.verdict} /></td><td><button onClick={() => edit('update', { table: 'campaigns', id: r.campaign_id, patch: { budget_inr: r.suggested_budget } })}>Apply</button></td></tr>)}</tbody></table></div><p className="sub" style={{ margin: 0 }}>Cap {opt.cap_per_campaign}; reserve {inr(opt.reserve)}; unallocated {inr(opt.unallocated)}; β {opt.beta_assumption}. Campaigns with too little data keep their budget.</p></>)}</div>
    <div className="grid2"><div className="card"><h2>Thresholds and capacity</h2><div className="row">{Object.keys(T).map(k => <label key={k}>{k.replaceAll('_', ' ')}<input type="number" step="any" style={{ width: 105 }} value={T[k]} onChange={e => setTh({ ...T, [k]: e.target.value })} /></label>)}<button className="p" onClick={async () => { if (!(await edit('settings', { patch: T })).error) setTh(null); }}>Save</button></div></div>
      <div className="card"><h2>Targets and budget (from {s.as_of})</h2><div className="row">{[['unique_external_visitors_goal', 'Visitors', s.totals.visitor_goal], ['registration_goal', 'Registrations', s.totals.registration_goal], ['identified_external_people_goal', 'Leads', s.totals.people_goal], ['marketing_budget_inr', 'Budget ₹', s.totals.budget]].map(([k, l, v]) => <label key={k}>{l}<input type="number" style={{ width: 110 }} placeholder={v ?? ''} value={tg[k] || ''} onChange={e => setTg({ ...tg, [k]: e.target.value })} /></label>)}<button className="p" onClick={async () => { if (!(await edit('setTarget', { date: s.as_of, patch: tg })).error) setTg({}); }}>Save</button></div></div></div>
    <button onClick={() => askBot('Given current verdicts, budgets and constraints, what should we scale, change and stop this week? Give a ranked list with evidence, then propose the single most valuable action.')}>Ask analyst for a weekly decision</button>
  </>;
}

const COLS = { todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' };
export function Execute({ s, tasks, audit, edit }) {
  const [f, setF] = useState({ title: '', campaign_id: '', owner_name: '', due_date: '', priority: 'medium' }), [own, setOwn] = useState(''), [ed, setEd] = useState(null);
  const owners = [...new Set([...tasks.map(t => t.owner_name), ...s.campaigns.map(c => c.owner_name)].filter(Boolean))];
  const nm = id => s.campaigns.find(c => c.campaign_id === id)?.campaign_name, shown = tasks.filter(t => !own || t.owner_name === own);
  const done = tasks.filter(t => t.status === 'done').length;
  return <>
    <div className="tiles"><Tile label="Open tasks" value={tasks.length - done} small={`${done} done`} /><Tile label="Overdue" value={tasks.filter(t => t.status !== 'done' && t.due_date && t.due_date < s.as_of).length} small={`as of ${s.as_of}`} /><Tile label="Blocked" value={tasks.filter(t => t.status === 'blocked').length} small="need help" /></div>
    <div className="card"><h2>Add task</h2><form className="row" onSubmit={async e => { e.preventDefault(); if (!(await edit('createTask', f)).error) setF({ ...f, title: '' }); }}><label style={{ flex: 1, minWidth: 200 }}>Task<input required value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label><label>Campaign<select value={f.campaign_id} onChange={e => setF({ ...f, campaign_id: e.target.value })}><option value="">None</option>{s.campaigns.map(c => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select></label><label>Owner<input list="own" value={f.owner_name} onChange={e => setF({ ...f, owner_name: e.target.value })} /></label><datalist id="own">{owners.map(o => <option key={o}>{o}</option>)}</datalist><label>Due<input type="date" value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} /></label><label>Priority<select value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}>{['low', 'medium', 'high'].map(p => <option key={p}>{p}</option>)}</select></label><button className="p">Add</button></form></div>
    <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h2>Board</h2><label>Owner <select value={own} onChange={e => setOwn(e.target.value)}><option value="">All</option>{owners.map(o => <option key={o}>{o}</option>)}</select></label></div>
      <div className="board">{Object.entries(COLS).map(([k, l]) => <div className="col" key={k}><h3>{l}</h3>{shown.filter(t => t.status === k).map(t => <div key={t.id} className={'task' + (k !== 'done' && t.due_date && t.due_date < s.as_of ? ' late' : '')}>
        {ed === t.id ? <form onSubmit={async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); if (!(await edit('updateTask', { id: t.id, patch: d })).error) setEd(null); }}><input name="title" defaultValue={t.title} aria-label="Title" style={{ width: '100%' }} /><input name="owner_name" defaultValue={t.owner_name || ''} aria-label="Owner" style={{ width: '100%' }} /><input name="due_date" type="date" defaultValue={t.due_date || ''} aria-label="Due" style={{ width: '100%' }} /><button className="p">Save</button> <button type="button" onClick={() => setEd(null)}>Cancel</button></form>
          : <><b>{t.title}</b><small>{nm(t.campaign_id) || 'General'} · {t.owner_name || 'No owner'}</small><small>{t.due_date ? `Due ${t.due_date}` : 'No deadline'} · {t.priority}{k !== 'done' && t.due_date && t.due_date < s.as_of ? ' · Overdue' : ''}{t.source === 'copilot' ? ' · from AI' : ''}</small>{t.rationale && <small>Why: {t.rationale}</small>}<select aria-label="Status" value={t.status} onChange={e => edit('updateTask', { id: t.id, patch: { status: e.target.value } })}>{Object.entries(COLS).map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select> <button onClick={() => setEd(t.id)}>Edit</button> <button className="d" onClick={() => confirm('Delete this task?') && edit('deleteTask', { id: t.id })}>Delete</button></>}</div>)}</div>)}</div></div>
    <div className="card"><h2>Change log</h2><div className="scroll"><table><tbody>{audit.length ? audit.map(a => <tr key={a.id}><td>{new Date(a.at).toLocaleString('en-IN')}</td><td>{a.actor}</td><td>{a.action}</td><td><code>{JSON.stringify(a.detail?.args ?? a.detail).slice(0, 140)}</code></td></tr>) : <tr><td>No changes yet.</td></tr>}</tbody></table></div></div>
  </>;
}

function parseCsv(t) {
  const R = []; let row = [], cur = '', inQ = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (inQ) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += ch; } else if (ch === '"') inQ = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); R.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur.replace(/\r$/, '')); R.push(row); }
  const [h, ...b] = R.filter(r => r.some(x => x.trim())); return b.map(r => Object.fromEntries(h.map((k, i) => [k.replace(/^﻿/, '').trim(), r[i] ?? ''])));
}
const TABLES = ['daily_marketing', 'registrations', 'registration_history', 'checkins', 'people', 'interactions', 'campaigns', 'targets'];
export function Data({ s, season, edit }) {
  const [t, setT] = useState('daily_marketing'), [q, setQ] = useState(''), [camp, setCamp] = useState(''), [d, setD] = useState(null), [p, setP] = useState({}), [info, setInfo] = useState(''), [k, setK] = useState(0);
  useEffect(() => { const x = setTimeout(() => fetch(`/api/rows?${new URLSearchParams({ season, table: t, search: q, campaign: camp })}`).then(r => r.json()).then(r => { setD(r); setP({}); }), 250); return () => clearTimeout(x); }, [t, q, camp, season, k, s]);
  const cols = d?.rows ? [...new Set([d.key, ...d.edit, 'provenance'])] : [];
  return <>
    <div className="card"><h2>Edit the underlying data</h2><p className="sub">Saved to the database and recalculated everywhere, including the analyst. Originals are kept untouched and can be restored.</p>
      <div className="row"><label>Table<select value={t} onChange={e => { setT(e.target.value); setD(null); }}>{TABLES.map(x => <option key={x}>{x}</option>)}</select></label><label>Campaign<select value={camp} onChange={e => setCamp(e.target.value)}><option value="">All</option>{s.campaigns.map(c => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select></label><label>Search<input value={q} onChange={e => setQ(e.target.value)} /></label>
        <label>Import CSV into {t}<input type="file" accept=".csv" onChange={async e => { const f = e.target.files[0]; if (!f) return; const r = await edit('insertRows', { table: t, list: parseCsv(await f.text()) }); setInfo(r.error ? '' : `Imported ${r.result.inserted} rows. A repeated ID replaces the earlier copy.`); e.target.value = ''; setK(k + 1); }} /></label>
        <button className="d" onClick={() => confirm(`Restore all ${season} data, targets and settings to the originals? Tasks are kept.`) && edit('reset', {})}>Reset {season} to original</button></div>
      {info && <p>{info}</p>}{d?.error && <p className="note err">{d.error}</p>}
      {d?.rows && <><p className="sub" style={{ margin: '10px 0' }}>Showing {d.rows.length} of {n(d.total)} rows. CSV needs a header row with {d.key === 'rid' ? '' : d.key + ', '}{d.edit.join(', ')}.</p><div className="scroll"><table><thead><tr>{cols.map(x => <th key={x}>{x}</th>)}<th /></tr></thead><tbody>{d.rows.map(r => <tr key={r.rid}>{cols.map(x => <td key={x}>{d.edit.includes(x) ? <input aria-label={x} style={{ width: 130 }} value={p[r.rid]?.[x] ?? r[x] ?? ''} onChange={e => setP({ ...p, [r.rid]: { ...p[r.rid], [x]: e.target.value } })} /> : String(r[x] ?? '')}</td>)}<td><button className="p" disabled={!p[r.rid]} onClick={() => edit('update', { table: t, id: r[d.key], patch: p[r.rid] })}>Save</button></td></tr>)}</tbody></table></div></>}</div>
  </>;
}
