'use client';
import { useCallback, useEffect, useState } from 'react';
import { Overview, Campaigns, Decide, Execute, Data } from './views';
import Copilot from './copilot';

const TABS = { overview: 'Overview', campaigns: 'Campaigns', decide: 'Decide', execute: 'Execute', data: 'Data' };
export default function Page() {
  const [season, setSeason] = useState('2027'), [asOf, setAsOf] = useState(''), [tab, setTab] = useState('overview');
  const [st, setSt] = useState(null), [err, setErr] = useState(''), [msg, setMsg] = useState(''), [ask, setAsk] = useState(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/state?season=${season}&asOf=${asOf}`).then(r => r.json()).catch(e => ({ error: e.message }));
    if (r.error) setErr(r.error); else { setSt(r); setErr(''); }
  }, [season, asOf]);
  useEffect(() => { load(); }, [load]);
  const edit = useCallback(async (op, args, actor) => {
    const r = await fetch('/api/edit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, season, args, actor }) }).then(r => r.json()).catch(e => ({ error: e.message }));
    if (r.error) setErr(r.error); else { setErr(''); setMsg('Saved. Analytics recalculated.'); setTimeout(() => setMsg(''), 3000); await load(); }
    return r;
  }, [season, load]);
  const s = st?.snap, props = { ...st, s, edit, season, asOf: s?.as_of, setTab, askBot: t => setAsk({ t, k: Date.now() }) };
  return <>
    <header>
      <h1>Festival Growth Center</h1>
      <nav aria-label="Sections">{Object.entries(TABS).map(([k, v]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{v}</button>)}</nav>
      <div className="sp" />
      <label>Season <select value={season} onChange={e => { setSeason(e.target.value); setAsOf(''); setSt(null); }}><option value="2027">Bengaluru 2027 (simulated)</option><option value="2025">CampusFest 2025 (original data)</option></select></label>
      <label>As of <input type="date" value={asOf || s?.as_of || ''} onChange={e => setAsOf(e.target.value)} /></label>
    </header>
    <div className="shell">
      <main>
        {err && <div className="note err" role="alert">{err}</div>}{msg && <div className="note info" role="status">{msg}</div>}
        {s && <div className="note">{season === '2027' ? 'Simulated season: campaign results, budgets and capacity are assumptions. Only the show-up and walk-in benchmarks come from the 2025 dataset.' : 'Original RISA dataset: deduplicated, external people only, nothing later than the as-of date is visible.'}</div>}
        {!s ? <p>Loading…</p> : tab === 'overview' ? <Overview {...props} /> : tab === 'campaigns' ? <Campaigns {...props} /> : tab === 'decide' ? <Decide {...props} /> : tab === 'execute' ? <Execute {...props} /> : <Data {...props} />}
      </main>
      <Copilot season={season} asOf={s?.as_of} edit={edit} ask={ask} />
    </div>
  </>;
}
