import { tx, q } from './db.mjs';
// Every write: validated, in one transaction, audited. Editable columns are allow-listed.
const COLS = {
  targets: { key: 'rid', edit: ['effective_at', 'identified_external_people_goal', 'registration_goal', 'unique_external_visitors_goal', 'marketing_budget_inr', 'target_version'] },
  campaigns: { key: 'campaign_id', edit: ['campaign_name', 'channel', 'target_audience', 'objective', 'owner_name', 'status', 'budget_inr', 'planned_start_at', 'planned_end_at', 'benchmark_campaign_id', 'benchmark_showup', 'bet'] },
  daily_marketing: { key: 'activity_id', edit: ['campaign_id', 'activity_date', 'impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr'] },
  people: { key: 'person_id', edit: ['person_name', 'person_type', 'first_seen_at', 'first_touch_source', 'first_campaign_id'] },
  interactions: { key: 'interaction_id', edit: ['person_id', 'campaign_id', 'occurred_at', 'event_type', 'detail'] },
  registrations: { key: 'registration_id', edit: ['person_id', 'campaign_id', 'registered_at'] },
  registration_history: { key: 'history_id', edit: ['registration_id', 'person_id', 'campaign_id', 'effective_at', 'status'] },
  checkins: { key: 'event_id', edit: ['person_id', 'registration_id', 'campaign_id', 'occurred_at', 'result', 'verification', 'source'] },
};
export const TABLES = Object.keys(COLS);
const SETTINGS = ['daily_capacity', 'person_days_per_visitor', 'generic_showup', 'scale_ratio', 'change_ratio', 'stop_ratio', 'min_sample', 'stretch_visitors', 'default_as_of'];
const TASK = ['title', 'campaign_id', 'owner_name', 'due_date', 'status', 'priority', 'rationale'];
const need = (c, m) => { if (!c) throw new Error(m); };
const blank = v => (v === '' || v === undefined ? null : v);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export async function rows(season, table, { search = '', campaign = '', limit = 50 } = {}) {
  need(COLS[table], 'Unknown table');
  const p = [season]; let w = 'season=$1';
  if (search) { p.push(`%${search}%`); w += ` and t::text ilike $${p.length}`; }
  const cc = table === 'people' ? 'first_campaign_id' : 'campaign_id';
  if (campaign && table !== 'targets') { p.push(campaign); w += ` and ${cc}=$${p.length}`; }
  return { key: COLS[table].key, edit: COLS[table].edit, rows: await q(`select * from app.${table} t where ${w} order by rid desc limit ${Math.min(200, +limit || 50)}`, p), total: (await q(`select count(*) n from app.${table} t where ${w}`, p))[0].n };
}

const OPS = {
  async update(r, season, { table, id, patch }) {
    const c = COLS[table]; need(c, 'Unknown table');
    const keys = Object.keys(patch).filter(k => c.edit.includes(k)); need(keys.length, 'Nothing editable in this change');
    // duplicates share an id, so all copies change together
    const res = await r(`update app.${table} set ${keys.map((k, i) => `${k}=$${i + 3}`).join(',')},provenance='user_edit' where season=$1 and ${c.key}=$2 returning rid`, [season, id, ...keys.map(k => blank(patch[k]))]);
    need(res.length, 'Row not found'); return { updated: res.length };
  },
  async insertRows(r, season, { table, list }) {
    const c = COLS[table]; need(c, 'Unknown table'); need(Array.isArray(list) && list.length && list.length <= 5000, 'Provide 1-5000 rows');
    const cols = [...new Set([...(c.key === 'rid' ? [] : [c.key]), ...c.edit])];
    for (const x of list) need(c.key === 'rid' || x[c.key], `Every row needs ${c.key}`);
    const used = cols.filter(k => list.some(x => blank(x[k]) != null));
    const clean = list.map(x => Object.fromEntries(used.map(k => [k, blank(x[k])])));
    // same stable id = import retry: the new copy replaces the old one
    if (table === 'campaigns') for (const x of clean) await r('delete from app.campaigns where season=$1 and campaign_id=$2', [season, x.campaign_id]);
    await r(`insert into app.${table}(season,provenance,${used.join(',')}) select $1,'user_edit',${used.map(k => 'j.' + k).join(',')} from json_populate_recordset(null::app.${table},$2::json) j`, [season, JSON.stringify(clean)]);
    return { inserted: clean.length };
  },
  async adjustSpend(r, season, { campaign_id, date, amount }) {
    const [c] = await r('select campaign_name from app.campaigns where season=$1 and campaign_id=$2', [season, campaign_id]); need(c, 'Unknown campaign');
    need(Number.isInteger(+amount) && +amount !== 0, 'Amount must be a non-zero whole number of rupees');
    await r("insert into app.daily_marketing(season,provenance,activity_id,campaign_id,campaign_name,activity_date,marketing_spend_inr,platform) values($1,'user_edit',$2,$3,$4,$5,$6,'manual ledger adjustment')", [season, 'ADJ-' + uid(), campaign_id, c.campaign_name, date, +amount]);
    return { posted: +amount };
  },
  async batch(r, season, { campaign_id, date, leads = 0, registered = 0, confirmed = 0, attended = 0 }) {
    [leads, registered, confirmed, attended] = [leads, registered, confirmed, attended].map(Number);
    need([leads, registered, confirmed, attended].every(n => Number.isInteger(n) && n >= 0) && leads > 0 && leads <= 2000, 'Counts must be whole numbers; leads 1-2000');
    need(leads >= registered && registered >= confirmed && confirmed >= attended, 'Funnel must shrink: leads ≥ registered ≥ confirmed ≥ attended');
    const [c] = await r('select * from app.campaigns where season=$1 and campaign_id=$2', [season, campaign_id]); need(c, 'Unknown campaign');
    const [st] = await r('select * from app.settings where season=$1', [season]), b = uid();
    const g = (n, f) => JSON.stringify(Array.from({ length: n }, (_, i) => f(i)));
    const base = i => ({ season, provenance: 'user_edit', person_id: `B${b}-${i}`, person_name: `Batch person ${i + 1}`, campaign_id, campaign_name: c.campaign_name, owner_name: c.owner_name });
    const put = (t, cols, json) => r(`insert into app.${t}(${cols}) select ${cols} from json_populate_recordset(null::app.${t},$1::json)`, [json]);
    await put('people', 'season,provenance,person_id,person_name,person_type,first_seen_at,first_touch_source,first_campaign_id,first_campaign_name,owner_name', g(leads, i => ({ ...base(i), person_type: 'external', first_seen_at: `${date} 09:00:00`, first_touch_source: 'campaign', first_campaign_id: campaign_id, first_campaign_name: c.campaign_name })));
    if (registered) {
      await put('registrations', 'season,provenance,registration_id,person_id,person_name,campaign_id,campaign_name,owner_name,registered_at', g(registered, i => ({ ...base(i), registration_id: `BR${b}-${i}`, registered_at: `${date} 10:00:00` })));
      await put('registration_history', 'season,provenance,history_id,registration_id,person_id,person_name,campaign_id,campaign_name,owner_name,effective_at,status', g(registered, i => ({ ...base(i), history_id: `BH${b}-${i}`, registration_id: `BR${b}-${i}`, effective_at: `${date} 11:00:00`, status: i < confirmed ? 'confirmed' : 'interested' })));
    }
    if (attended) await put('checkins', 'season,provenance,event_id,registration_id,person_id,person_name,campaign_id,campaign_name,owner_name,occurred_at,result,verification,source', g(attended, i => ({ ...base(i), event_id: `BC${b}-${i}`, registration_id: `BR${b}-${i}`, occurred_at: `${st.event_start} 11:00:00`, result: 'admitted', verification: 'verified', source: 'manual' })));
    return { leads, registered, confirmed, attended };
  },
  async setStatus(r, season, { registration_id, status, date }) {
    need(['interested', 'confirmed', 'cancelled', 'waitlisted'].includes(status), 'Bad status');
    const [x] = await r('select * from app.registrations where season=$1 and registration_id=$2 limit 1', [season, registration_id]); need(x, 'Registration not found');
    await r("insert into app.registration_history(season,provenance,history_id,registration_id,person_id,person_name,campaign_id,campaign_name,owner_name,effective_at,status) values($1,'user_edit',$2,$3,$4,$5,$6,$7,$8,$9,$10)", [season, 'UH' + uid(), registration_id, x.person_id, x.person_name, x.campaign_id, x.campaign_name, x.owner_name, `${date} 23:59:59`, status]);
    return { registration_id, status };
  },
  async setTarget(r, season, { date, patch }) {
    const [t] = await r('select * from app.targets where season=$1 and effective_at<($2::date+1) order by effective_at desc,rid desc limit 1', [season, date]);
    const n = { ...t, ...Object.fromEntries(Object.entries(patch).filter(([k, v]) => COLS.targets.edit.includes(k) && blank(v) != null)) };
    for (const k of ['identified_external_people_goal', 'registration_goal', 'unique_external_visitors_goal', 'marketing_budget_inr']) need(Number.isInteger(+n[k]) && +n[k] > 0, `${k} must be a positive whole number`);
    await r("insert into app.targets(season,provenance,effective_at,identified_external_people_goal,registration_goal,unique_external_visitors_goal,marketing_budget_inr,target_version) values($1,'user_edit',$2,$3,$4,$5,$6,'User-edited plan')", [season, `${date} 00:00:00`, n.identified_external_people_goal, n.registration_goal, n.unique_external_visitors_goal, n.marketing_budget_inr]);
    return { ok: true };
  },
  async settings(r, season, { patch }) {
    const k = Object.keys(patch).filter(x => SETTINGS.includes(x)); need(k.length, 'Nothing to change');
    await r(`update app.settings set ${k.map((x, i) => `${x}=$${i + 2}`).join(',')} where season=$1`, [season, ...k.map(x => blank(patch[x]))]);
    const [s] = await r('select * from app.settings where season=$1', [season]);
    need(+s.scale_ratio < +s.change_ratio && +s.change_ratio < +s.stop_ratio, 'Thresholds must satisfy scale < change < stop');
    return { ok: true };
  },
  async createCampaign(r, season, { campaign_name, channel, owner_name, budget_inr, objective, benchmark_campaign_id, benchmark_showup }) {
    need(campaign_name, 'Name required');
    const id = 'U' + uid().slice(-6).toUpperCase(), [s] = await r('select * from app.settings where season=$1', [season]);
    await r("insert into app.campaigns(season,provenance,campaign_id,campaign_name,channel,owner_name,budget_inr,objective,status,planned_start_at,planned_end_at,benchmark_campaign_id,benchmark_showup) values($1,'user_edit',$2,$3,$4,$5,$6,$7,'active',$8,$9,$10,$11)", [season, id, campaign_name, blank(channel), blank(owner_name), blank(budget_inr), blank(objective), s.default_as_of, s.event_end, blank(benchmark_campaign_id), blank(benchmark_showup)]);
    return { campaign_id: id };
  },
  async createTask(r, season, x) {
    need(x.title && String(x.title).trim(), 'Title required');
    if (x.campaign_id) need((await r('select 1 from app.campaigns where season=$1 and campaign_id=$2', [season, x.campaign_id])).length, 'Unknown campaign');
    if (x.due_date) need(/^\d{4}-\d{2}-\d{2}$/.test(x.due_date), 'due_date must be YYYY-MM-DD');
    const [t] = await r('insert into app.tasks(season,title,campaign_id,owner_name,due_date,priority,source,rationale) values($1,$2,$3,$4,$5,$6,$7,$8) returning id', [season, String(x.title).trim().slice(0, 200), blank(x.campaign_id), blank(x.owner_name), blank(x.due_date), x.priority || 'medium', x.source === 'copilot' ? 'copilot' : 'manual', blank(x.rationale)]);
    return { task_id: t.id };
  },
  async updateTask(r, season, { id, patch }) {
    const k = Object.keys(patch).filter(x => TASK.includes(x)); need(k.length, 'Nothing to change');
    const res = await r(`update app.tasks set ${k.map((x, i) => `${x}=$${i + 3}`).join(',')},updated_at=now() where season=$1 and id=$2 returning id`, [season, id, ...k.map(x => blank(patch[x]))]);
    need(res.length, 'Task not found'); return { task_id: id };
  },
  async deleteTask(r, season, { id }) { const x = await r('delete from app.tasks where season=$1 and id=$2 returning id', [season, id]); need(x.length, 'Task not found'); return { deleted: id }; },
  async moveBudget(r, season, { from_campaign_id, to_campaign_id, amount }) {
    amount = Math.round(+amount); need(amount > 0, 'Amount must be positive'); need(from_campaign_id !== to_campaign_id, 'Pick two different campaigns');
    const cs = await r('select campaign_id,campaign_name,budget_inr from app.campaigns where season=$1 and campaign_id in($2,$3) for update', [season, from_campaign_id, to_campaign_id]); need(cs.length === 2, 'Unknown campaign');
    need(cs.every(c => c.budget_inr != null), 'Campaign budgets are not set in this season (the original data has only a total budget)');
    const f = cs.find(c => c.campaign_id === from_campaign_id);
    const [{ n }] = await r('select coalesce(sum(marketing_spend_inr),0)::int n from fn.dm($1,$2) where campaign_id=$3', [season, '9999-01-01', from_campaign_id]);
    need(f.budget_inr - amount >= n, `${f.campaign_name} has spent ₹${n}; only ₹${f.budget_inr - n} can move`);
    await r('update app.campaigns set budget_inr=budget_inr-$3 where season=$1 and campaign_id=$2', [season, from_campaign_id, amount]);
    await r('update app.campaigns set budget_inr=budget_inr+$3 where season=$1 and campaign_id=$2', [season, to_campaign_id, amount]);
    return { moved: amount };
  },
  async setCampaignStatus(r, season, { campaign_id, status }) {
    need(['active', 'paused', 'ended'].includes(status), 'Bad status');
    const x = await r('update app.campaigns set status=$3 where season=$1 and campaign_id=$2 returning campaign_id', [season, campaign_id, status]); need(x.length, 'Unknown campaign'); return { campaign_id, status };
  },
  async reset(r, season) {
    for (const t of TABLES) { await r(`delete from app.${t} where season=$1`, [season]); await r(`insert into app.${t} select * from raw.${t} where season=$1`, [season]); }
    await r('delete from app.settings where season=$1', [season]); await r('insert into app.settings select * from app.settings_default where season=$1', [season]);
    return { reset: season };
  },
};
export async function edit(op, season, args, actor = 'user') {
  need(Object.hasOwn(OPS, op), 'Unknown operation'); need(['2025', '2027'].includes(season), 'Unknown season');
  return tx(async r => {
    const out = await OPS[op](r, season, args || {});
    const detail = JSON.stringify({ args: op === 'insertRows' ? { table: args.table, n: args.list.length } : args, out });
    await r('insert into app.audit(season,actor,action,detail) values($1,$2,$3,$4::jsonb)', [season, actor, op, detail]);
    return out;
  });
}
