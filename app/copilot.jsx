'use client';
import { useEffect, useRef, useState } from 'react';

const inline = t => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((x, i) => x.startsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : x.startsWith('`') ? <code key={i}>{x.slice(1, -1)}</code> : x);
function Md({ text }) {
  const out = [], L = text.split('\n');
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (/^\s*\|/.test(l)) { const rows = []; while (i < L.length && /^\s*\|/.test(L[i])) rows.push(L[i++]); i--; const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim()); const body = rows.filter(r => !/^[\s|:-]+$/.test(r)); out.push(<div className="scroll" key={i}><table><thead><tr>{cells(body[0]).map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{body.slice(1).map((r, k) => <tr key={k}>{cells(r).map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>); }
    else if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const it = []; while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) it.push(L[i++].replace(/^\s*([-*]|\d+\.)\s+/, '')); i--; out.push(<ul key={i}>{it.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>); }
    else if (l.trim()) out.push(<p key={i}>{inline(l.replace(/^#+\s*/, ''))}</p>);
  }
  return out;
}
function Proposal({ p, edit, season, onDone }) {
  const [state, set] = useState('');
  const go = async () => { set('saving'); const r = await edit(p.op, p.args, 'copilot-confirmed'); set(r.error ? 'Failed: ' + r.error : 'done'); if (!r.error) onDone(p.label); };
  return <div className="prop"><b>Proposed action</b><p>{p.label}</p>{p.rationale && <small>{p.rationale}</small>}
    {p.season !== season ? <p>Switch back to season {p.season} to confirm.</p> : state === 'done' ? <p>✓ Confirmed and saved.</p> : state === 'dismissed' ? <p>Dismissed. Nothing changed.</p> : <div className="row"><button className="p" disabled={state === 'saving'} onClick={go}>Confirm</button><button onClick={() => set('dismissed')}>Dismiss</button>{state.startsWith('Failed') && <span>{state}</span>}</div>}</div>;
}
const SUG = ['What is our biggest problem right now, and what should we do first?', 'Which campaigns should we scale, change or stop, and why?', 'Create a task for the top bottleneck', 'What share of visitors were women?'];
export default function Copilot({ season, asOf, edit, ask }) {
  const [msgs, setMsgs] = useState([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), end = useRef(null);
  useEffect(() => { setMsgs([]); }, [season]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [msgs, busy]);
  const send = async t => {
    t = t.trim(); if (!t || busy) return;
    const next = [...msgs, { role: 'user', text: t }]; setMsgs(next); setText(''); setBusy(true);
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ season, asOf, messages: next.filter(m => !m.error).map(m => ({ role: m.role, text: m.text })) }) }).then(r => r.json()).catch(e => ({ error: e.message }));
    setBusy(false); setMsgs(m => [...m, r.error ? { role: 'model', text: r.error, error: true } : { role: 'model', ...r }]);
  };
  useEffect(() => { if (ask?.t) send(ask.t); }, [ask]); // eslint-disable-line
  return <aside className="bot" aria-label="AI Growth Analyst">
    <h2>AI Growth Analyst <small style={{ color: 'var(--mute)', fontWeight: 400 }}>· {season} as of {asOf || '…'}</small></h2>
    <div className="msgs" aria-live="polite">
      {!msgs.length && <div className="msg model"><p>I query the live data for every answer, show the queries I ran, and say so when the data cannot answer. I change nothing until you press Confirm.</p><div className="sug">{SUG.map(x => <button key={x} onClick={() => send(x)}>{x}</button>)}</div></div>}
      {msgs.map((m, i) => <div key={i} className={'msg ' + m.role}>
        {m.error ? <p style={{ color: 'var(--bad)' }}>{m.text}</p> : <Md text={m.text} />}
        {m.proposals?.map((p, j) => <Proposal key={j} p={p} edit={edit} season={season} onDone={l => setMsgs(x => [...x, { role: 'user', text: `[Confirmed in app] ${l}` }])} />)}
        {m.role === 'model' && !m.error && <>
          {!m.grounded && <p style={{ color: 'var(--warn)' }}>⚠ No data query was run for this reply.</p>}
          {m.unverified?.length > 0 && <p style={{ color: 'var(--warn)' }}>⚠ Not found directly in query results, check before using: {m.unverified.join(', ')}</p>}
          <details><summary>{m.trace.length} data {m.trace.length === 1 ? 'query' : 'queries'} · as of {m.as_of} · {m.model}</summary>{m.trace.map((t, j) => <div key={j}><b>{t.tool}</b><pre>{t.args.sql || JSON.stringify(t.args)}</pre><pre>{t.error || t.result}</pre></div>)}</details></>}
      </div>)}
      {busy && <div className="msg model">Querying the data…</div>}<div ref={end} />
    </div>
    <form onSubmit={e => { e.preventDefault(); send(text); }}><textarea aria-label="Ask about your data" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }} placeholder="Ask about your data" /><button className="p" disabled={busy}>Ask</button></form>
  </aside>;
}
