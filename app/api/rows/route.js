import { rows } from '../../../lib/edits.mjs';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const u = new URL(req.url).searchParams;
  try { return Response.json(await rows(u.get('season'), u.get('table'), { search: u.get('search') || '', campaign: u.get('campaign') || '', limit: 50 })); }
  catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
