import { snapshot, curve } from '../../../lib/metrics.mjs';
import { q } from '../../../lib/db.mjs';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const u = new URL(req.url).searchParams, season = u.get('season') || '2027', asOf = u.get('asOf') || null;
  try {
    const snap = await snapshot(season, asOf);
    const [line, tasks, audit] = await Promise.all([curve(season, snap.as_of), q('select * from app.tasks where season=$1 order by due_date nulls last,id', [season]), q('select id,at,actor,action,detail from app.audit where season=$1 order by id desc limit 25', [season])]);
    return Response.json({ snap, line, tasks, audit });
  } catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
