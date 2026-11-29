import { q } from '../../../lib/db.mjs';
export const dynamic = 'force-dynamic';
export async function GET() { try { const [r] = await q('select count(*) n from app.campaigns'); return Response.json({ ok: true, campaigns: r.n, ai: !!process.env.GEMINI_API_KEY }); } catch (e) { return Response.json({ ok: false, error: e.message }, { status: 500 }); } }
