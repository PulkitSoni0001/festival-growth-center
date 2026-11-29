import { simulate, optimise } from '../../../lib/metrics.mjs';
export async function POST(req) {
  try { const b = await req.json(); return Response.json(b.kind === 'optimise' ? await optimise(b.season, b.asOf, b) : await simulate(b.season, b.asOf, b.moves || [], b)); }
  catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
