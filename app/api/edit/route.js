import { edit } from '../../../lib/edits.mjs';
export async function POST(req) {
  try { const { op, season, args, actor } = await req.json(); return Response.json({ ok: true, result: await edit(op, season, args, actor === 'copilot-confirmed' ? actor : 'user') }); }
  catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
