import { q, tx } from './db.mjs';
// The one analysis layer. Screens, the simulator and the copilot all call snapshot(); nothing recomputes elsewhere.
const div = (a, b) => (b ? a / b : null);
const DAY = 864e5;
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export async function scope(season, asOf) {
  const [st] = await q('select * from app.settings where season=$1', [season]);
  if (!st) throw new Error(`Unknown season ${season}; use 2025 or 2027`);
  if (asOf && !isDate(asOf)) throw new Error('as_of must be YYYY-MM-DD');
  return { st, asOf: asOf || st.default_as_of };
}

// Activity within (from, to], counted once per person, from the as-of `to` state.
async function windowStats(season, from, to) {
  const rows = await q(`with p as(select * from fn.ppl($1,$3) where person_type='external'),
    l as(select first_campaign_id cid,count(*) n from p where first_touch_source='campaign' and first_seen_at>=fn.cut($2) group by 1),
    r as(select x.campaign_id cid,count(distinct x.person_id) n from fn.regs($1,$3) x join p on p.person_id=x.person_id where x.registered_at>=fn.cut($2) group by 1),
    m as(select campaign_id cid,sum(marketing_spend_inr)::int n from fn.dm($1,$3) where activity_date>$2 group by 1)
    select c.campaign_id,coalesce(l.n,0) leads,coalesce(r.n,0) registered,coalesce(m.n,0) spend from app.campaigns c left join l on l.cid=c.campaign_id left join r on r.cid=c.campaign_id left join m on m.cid=c.campaign_id where c.season=$1`, [season, from, to]);
  return Object.fromEntries(rows.map(r => [r.campaign_id, r]));
}

export async function comparePeriods(season, from1, to1, from2, to2) {
  const { st } = await scope(season);
  for (const d of [from1, to1, from2, to2]) if (!isDate(d)) throw new Error('dates must be YYYY-MM-DD');
  // callers give inclusive start dates
  const a = await windowStats(season, addDays(from1, -1), to1), b = await windowStats(season, addDays(from2, -1), to2);
  const cs = await q('select campaign_id,campaign_name from app.campaigns where season=$1 order by 1', [st.season]);
  return cs.map(c => {
    const x = a[c.campaign_id], y = b[c.campaign_id];
    return { ...c, period1: { leads: x.leads, registered: x.registered, spend: x.spend, cost_per_reg: r1(div(x.spend, x.registered)) }, period2: { leads: y.leads, registered: y.registered, spend: y.spend, cost_per_reg: r1(div(y.spend, y.registered)) } };
  });
}
const r1 = x => (x == null ? null : Math.round(x * 10) / 10);
const r3 = x => (x == null ? null : Math.round(x * 1000) / 1000);

export async function snapshot(season, asOfIn) {
  const { st, asOf } = await scope(season, asOfIn);
  const phase = asOf < st.event_start ? 'pre' : asOf < st.event_end ? 'live' : 'post';
  const [t] = await q('select * from fn.totals($1,$2)', [season, asOf]);
  const base = await q('select * from fn.campaign_base($1,$2)', [season, asOf]);
  // 2027 uses the finished 2025 season as its benchmark. 2025 never sees its own later outcomes.
  const bench = season === '2027' ? await q("select * from fn.campaign_base('2025','2025-04-20')") : [];
  const [bt] = season === '2027' ? await q("select * from fn.totals('2025','2025-04-20')") : [null];
  const walkRate = bt ? div(bt.walkin_visitors, bt.registered_visitors) : 0;
  const remaining = phase === 'pre' ? Math.max(0, daysBetween(asOf, st.event_start)) : 0;
  const last = await windowStats(season, addDays(asOf, -14), asOf);
  const prev = await windowStats(season, addDays(asOf, -28), addDays(asOf, -14));
  const targetCpv = div(t.budget, t.visitor_goal);
  const sum = k => base.reduce((s, c) => s + c[k], 0);
  const avg = { l2r: div(sum('registered'), sum('leads')), r2c: div(sum('confirmed'), sum('registered') - sum('interested')), show: div(sum('confirmed_attended'), sum('confirmed')) };

  const campaigns = base.map(c => {
    const b = bench.find(x => x.campaign_id === c.benchmark_campaign_id);
    const resolved = c.registered - c.interested;
    const l2r = div(c.registered, c.leads), r2c = div(c.confirmed, resolved);
    let show, showSource;
    if (phase === 'post') { show = div(c.confirmed_attended, c.confirmed); showSource = 'actual'; }
    else if (b) { show = div(b.confirmed_attended, b.confirmed); showSource = `2025 ${b.campaign_name} actual (benchmark)`; }
    else if (c.benchmark_showup != null) { show = Number(c.benchmark_showup); showSource = 'assumption'; }
    else { show = Number(st.generic_showup); showSource = 'assumption (generic)'; }
    const expectedNow = phase === 'post' ? c.visitors : c.confirmed * (show ?? 0);
    const cpv = div(c.spend, expectedNow);
    const ref = b ? { l2r: div(b.registered, b.leads), r2c: div(b.confirmed, b.registered - b.interested), show: div(b.confirmed_attended, b.confirmed), name: `2025 ${b.campaign_name}` } : { ...avg, name: 'portfolio average' };
    // Bottleneck: which stage, if lifted to reference, adds most visitors
    const gains = [];
    if (c.leads >= st.min_sample && l2r != null && ref.l2r > l2r) gains.push(['lead → registration', l2r, ref.l2r, expectedNow * (ref.l2r / l2r - 1)]);
    if (c.registered >= st.min_sample && r2c && ref.r2c > r2c) gains.push(['registration → confirmed', r2c, ref.r2c, expectedNow * (ref.r2c / r2c - 1)]);
    if (phase === 'post' && show && ref.show > show) gains.push(['confirmed → attended', show, ref.show, expectedNow * (ref.show / show - 1)]);
    gains.sort((x, y) => y[3] - x[3]);
    const bn = gains[0] && gains[0][3] >= 1 ? { stage: gains[0][0], rate: r3(gains[0][1]), reference: r3(gains[0][2]), reference_name: ref.name, visitors_at_stake: Math.round(gains[0][3]) } : null;
    // Verdict from editable thresholds
    let verdict = 'insufficient', why;
    const ratio = div(cpv, targetCpv);
    if (c.channel === 'commitment') { verdict = 'measure'; why = 'Acquires nobody; judge on show-up lift against a holdout, which is not in the data yet.'; }
    else if (c.registered < st.min_sample || ratio == null) why = `Only ${c.registered} registrations; need ${st.min_sample} and a cost per visitor before judging.`;
    else {
      verdict = ratio <= Number(st.scale_ratio) ? 'scale' : ratio > Number(st.stop_ratio) ? 'stop' : ratio > Number(st.change_ratio) ? 'change' : 'hold';
      why = `${phase === 'post' ? 'Actual' : 'Expected'} ₹${Math.round(cpv)} per visitor is ${ratio.toFixed(2)}× the ₹${Math.round(targetCpv)} target (scale ≤${Number(st.scale_ratio)}×, change >${Number(st.change_ratio)}×, stop >${Number(st.stop_ratio)}×).`;
    }
    // Forecast, limited by the campaign's own remaining budget
    const w = last[c.campaign_id], p = prev[c.campaign_id];
    const paceSpend = (w.spend / 14) * remaining;
    const left = c.budget_inr == null ? Infinity : Math.max(0, c.budget_inr - c.spend);
    const afford = c.status === 'paused' || c.status === 'ended' && season === '2027' ? 0 : paceSpend > left ? left / paceSpend : 1;
    const futureReg = (w.registered / 14) * remaining * afford;
    const fc = (pm, sh) => phase === 'post' ? c.visitors : ((c.confirmed + c.interested * (r2c ?? 0)) + futureReg * pm * (r2c ?? 0)) * Math.min(1, Math.max(0, (show ?? 0) + sh));
    return {
      ...c, lead_to_reg: r3(l2r), reg_to_conf: r3(r2c), showup: r3(show), showup_source: showSource, cost_per_lead: r1(div(c.spend, c.leads)), cost_per_reg: r1(div(c.spend, c.registered)),
      cost_per_visitor: r1(cpv), cpv_basis: phase === 'post' ? 'actual visitors' : 'current confirmed × show-up benchmark', expected_visitors_now: Math.round(expectedNow), target_ratio: r3(ratio), verdict, why, bottleneck: bn,
      last14: w, prev14: p, spend_pct_of_budget: c.budget_inr ? r3(c.spend / c.budget_inr) : null, forecast: Math.round(fc(1, 0)), forecast_low: Math.round(fc(.75, -.05)), forecast_high: Math.round(fc(1.25, .05)), pace_limited_by_budget: afford < 1,
    };
  });
  const fsum = k => campaigns.reduce((s, c) => s + c[k], 0);
  const fin = k => phase === 'post' ? t.visitors : Math.round(fsum(k) * (1 + walkRate));
  const forecast = { visitors: fin('forecast'), low: fin('forecast_low'), high: fin('forecast_high'), walkin_rate: r3(walkRate), method: phase === 'post' ? 'Event over: actual verified visitors.' : `Confirmed now + last-14-day registration pace × ${remaining} days left (capped by each campaign's budget), × confirm rate, × show-up${season === '2027' ? ' from 2025 benchmarks, + 2025 walk-in ratio' : ' assumption'}. Range = pace ±25%, show-up ±5 points. No credit given for untested Commitment Engine lift.` };
  const capacity = st.daily_capacity ? { daily: st.daily_capacity, person_days_per_visitor: Number(st.person_days_per_visitor), max_unique: Math.floor(st.daily_capacity * (daysBetween(st.event_start, st.event_end) + 1) / Number(st.person_days_per_visitor)) } : null;
  if (capacity) capacity.used_by_forecast = r3(forecast.visitors / capacity.max_unique);
  const elapsed = Math.min(1, Math.max(0, daysBetween(st.campaign_start, asOf) / daysBetween(st.campaign_start, st.event_start)));
  return {
    season, as_of: asOf, phase, days_to_event: remaining, data_kind: season === '2025' ? 'original RISA dataset (plus any user edits)' : 'SIMULATED (assumptions)', settings: st, totals: { ...t, target_cost_per_visitor: r1(targetCpv), cost_per_visitor: phase === 'pre' ? null : r1(div(t.spend, t.visitors)), no_shows_confirmed: phase === 'post' ? t.confirmed - t.confirmed_attended : null, lead_to_reg: r3(div(t.registered, t.leads)), showup: phase === 'post' ? r3(div(t.confirmed_attended, t.confirmed)) : null, budget_left: t.budget == null ? null : t.budget - t.spend }, elapsed: r3(elapsed), windows: { last14: `${addDays(asOf, -13)} to ${asOf}`, prev14: `${addDays(asOf, -27)} to ${addDays(asOf, -14)}` }, forecast, capacity, campaigns,
  };
}

// Daily cumulative curve for the chart
export async function curve(season, asOfIn) {
  const { st, asOf } = await scope(season, asOfIn);
  return q(`with p as(select person_id from fn.ppl($1,$2) where person_type='external'),
   r as(select registered_at::date d,count(distinct x.person_id) n from fn.regs($1,$2) x join p on p.person_id=x.person_id group by 1),
   m as(select activity_date d,sum(marketing_spend_inr) n from fn.dm($1,$2) group by 1)
   select g::date::text d,coalesce(sum(r.n) over(order by g),0)::int registered,coalesce(sum(m.n) over(order by g),0)::int spend
   from generate_series($3::date,$2::date,'1 day') g left join r on r.d=g::date left join m on m.d=g::date order by 1`, [season, asOf, st.campaign_start]);
}

// What-if: diminishing returns visitors × ((S+Δ)/S)^β. β is an assumption, always reported.
export async function simulate(season, asOfIn, moves, opts = {}) {
  const s = await snapshot(season, asOfIn);
  const beta = Math.min(1, Math.max(.1, Number(opts.beta ?? .7)));
  const budget = opts.budget ?? s.totals.budget, cap = opts.daily_capacity ?? s.capacity?.daily ?? null;
  let total = 0, deltaVisitors = 0;
  const errors = [], rows = [];
  for (const m of moves) {
    const c = s.campaigns.find(x => x.campaign_id === m.campaign_id);
    const d = Math.round(Number(m.delta_inr));
    if (!c || !Number.isFinite(d)) { errors.push(`Unknown campaign or amount: ${JSON.stringify(m)}`); continue; }
    if (!c.spend || !c.expected_visitors_now) { errors.push(`${c.campaign_name}: no spend/visitor history, cannot model`); continue; }
    if (d < 0 && c.budget_inr != null && c.budget_inr + d < c.spend) { errors.push(`${c.campaign_name}: cannot cut below ₹${c.spend} already spent`); continue; }
    const plan = Math.max(c.budget_inr ?? c.spend, c.spend, 1);
    const vPlan = c.expected_visitors_now * Math.pow(plan / c.spend, beta);
    const dv = vPlan * (Math.pow(Math.max(0, plan + d) / plan, beta) - 1);
    total += d; deltaVisitors += dv;
    rows.push({ campaign_id: c.campaign_id, campaign: c.campaign_name, delta_inr: d, current_plan_inr: plan, modelled_visitor_change: Math.round(dv), verdict_now: c.verdict });
  }
  const planned = s.campaigns.reduce((a, c) => a + (c.budget_inr ?? c.spend), 0) + total;
  const newForecast = Math.round(s.forecast.visitors + deltaVisitors);
  const maxU = cap ? Math.floor(cap * (daysBetween(s.settings.event_start, s.settings.event_end) + 1) / Number(s.settings.person_days_per_visitor)) : null;
  return { beta_assumption: beta, rows, errors, net_budget_change: total, planned_budget_after: planned, budget_limit: budget, over_budget: budget != null && planned > budget, modelled_visitor_change: Math.round(deltaVisitors), forecast_before: s.forecast.visitors, forecast_after: newForecast, max_unique_visitors: maxU, over_capacity: maxU != null && newForecast > maxU, capacity_answer: maxU == null ? 'No capacity is recorded, so this cannot be checked.' : newForecast > maxU ? `NO: forecast ${newForecast} exceeds the ${maxU} unique-visitor ceiling by ${newForecast - maxU} (daily capacity ${cap} x event days / ${Number(s.settings.person_days_per_visitor)} person-days per visitor).` : `YES: forecast ${newForecast} is within the ${maxU} unique-visitor ceiling (daily capacity ${cap}); the ceiling assumes perfectly even days.`, budget_answer: budget == null ? 'No budget limit recorded.' : planned > budget ? `NO: planned budgets ${planned} exceed the limit ${budget} by ${planned - budget}.` : `YES: planned budgets ${planned} fit the limit ${budget}, leaving ${budget - planned}.`, spent_to_date: s.totals.spend, caveat: 'Modelled, not evidence: assumes each campaign keeps its current efficiency with exponent β. Campaign association is not proof of causal lift.' };
}

// Re-plan unspent budget greedily by modelled marginal visitors
export async function optimise(season, asOfIn, opts = {}) {
  const s = await snapshot(season, asOfIn), beta = Number(opts.beta ?? .7), step = 5000;
  const act = s.campaigns.filter(c => c.spend > 0 && c.expected_visitors_now > 0 && c.channel !== 'commitment' && c.registered >= s.settings.min_sample);
  const held = s.campaigns.filter(c => !act.includes(c)).reduce((a, c) => a + (c.budget_inr ?? c.spend), 0);
  const budget = Math.max(0, Number(opts.budget ?? s.totals.budget ?? 0));
  const reserve = Number(opts.reserve ?? budget * .07);
  let pool = budget - held - reserve - act.reduce((a, c) => a + c.spend, 0);
  const plan = Object.fromEntries(act.map(c => [c.campaign_id, c.spend]));
  const val = (c, x) => c.expected_visitors_now * Math.pow(x / c.spend, beta);
  const maxMult = Number(opts.max_multiple ?? 3);
  while (pool >= step) {
    const best = act.filter(c => plan[c.campaign_id] + step <= c.spend * maxMult).map(c => [c, val(c, plan[c.campaign_id] + step) - val(c, plan[c.campaign_id])]).sort((a, b) => b[1] - a[1])[0];
    if (!best) break;
    plan[best[0].campaign_id] += step; pool -= step;
  }
  return { beta_assumption: beta, cap_per_campaign: `${maxMult}× spend to date`, reserve: Math.round(reserve), unallocated: Math.round(pool), infeasible: pool < 0, rows: act.map(c => ({ campaign_id: c.campaign_id, campaign: c.campaign_name, spent: c.spend, current_budget: c.budget_inr, suggested_budget: plan[c.campaign_id], change: c.budget_inr == null ? null : plan[c.campaign_id] - c.budget_inr, verdict: c.verdict })) };
}

// Read-only SQL for the copilot: restricted role, read-only transaction, single statement, scoped views
export async function readSql(season, asOfIn, sql) {
  const { asOf } = await scope(season, asOfIn);
  const s = String(sql).trim().replace(/;\s*$/, '');
  if (!/^(select|with)\b/i.test(s) || s.includes(';')) throw new Error('Only a single SELECT/WITH statement is allowed');
  if (/\b(set_config|pg_sleep|pg_read|lo_|dblink)\w*/i.test(s)) throw new Error('Function not allowed');
  return tx(async r => {
    await r("select set_config('app.season',$1,true),set_config('app.as_of',$2,true),set_config('statement_timeout','8000',true),set_config('enable_nestloop','off',true)", [season, asOf]);
    await r('set transaction read only');
    await r('set local role copilot_ro');
    const rows = await r(`select * from (${s}) q limit 61`);
    const empty = !rows.length || rows.every(x => Object.values(x).every(v => v === 0 || v === null));
    return { as_of: asOf, season, row_count: Math.min(rows.length, 60), truncated: rows.length > 60, rows: rows.slice(0, 60), ...(empty ? { warning: 'Empty or all zero. Confirm the filter values exist before reporting zero.' } : {}) };
  });
}
