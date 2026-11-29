import { chat } from '../../../lib/copilot.mjs';
export const maxDuration = 60;
export async function POST(req) {
  try {
    const b = await req.json();
    if (!Array.isArray(b.messages) || !b.messages.length) throw new Error('Ask a question first');
    return Response.json(await chat(b));
  } catch (e) { return Response.json({ error: e.message, code: e.code }, { status: e.code === 'quota' ? 429 : e.code === 'nokey' ? 503 : 400 }); }
}
