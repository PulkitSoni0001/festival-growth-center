import path from 'node:path';
// DATABASE_URL -> Postgres (Supabase). Otherwise embedded Postgres (PGlite) in .pglite with the same SQL.
const g = globalThis;

// Split on the LAST @ so passwords with raw special characters (@ # / ?) work without URL-encoding.
function parse(url) {
  const m = url.trim().match(/^postgres(?:ql)?:\/\/([^:]+):(.*)@([^@/:]+):?(\d+)?\/([^?]+)/);
  if (!m) return { connectionString: url };
  let password = m[2];
  if (/%[0-9A-Fa-f]{2}/.test(password)) try { password = decodeURIComponent(password); } catch {}
  return { user: m[1], password, host: m[3], port: Number(m[4] || 5432), database: m[5] };
}

async function make() {
  if (process.env.DATABASE_URL) {
    const pg = (await import('pg')).default;
    pg.types.setTypeParser(20, Number);
    pg.types.setTypeParser(1700, Number);
    pg.types.setTypeParser(1082, s => s);
    pg.types.setTypeParser(1114, s => s);
    const local = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);
    const pool = new pg.Pool({ ...parse(process.env.DATABASE_URL), max: 4, ssl: local ? false : { rejectUnauthorized: false } });
    const run = c => async (text, values = []) => (await c.query({ text, values, queryMode: 'extended' })).rows;
    return {
      exec: s => pool.query(s),
      q: run(pool),
      tx: async f => {
        const c = await pool.connect();
        try { await c.query('begin'); const r = await f(run(c)); await c.query('commit'); return r; }
        catch (e) { await c.query('rollback').catch(() => {}); throw e; }
        finally { c.release(); }
      },
      end: () => pool.end(),
    };
  }
  if (process.env.VERCEL) throw new Error('DATABASE_URL is not set on Vercel. Add it under Settings, Environment Variables, then redeploy.');
  const { PGlite, types } = await import('@electric-sql/pglite');
  const db = new PGlite(path.join(process.cwd(), '.pglite'), { parsers: { [types.DATE]: s => s, [types.TIMESTAMP]: s => s, [types.INT8]: Number, [types.NUMERIC]: Number } });
  await db.waitReady;
  return {
    exec: s => db.exec(s),
    q: async (t, p = []) => (await db.query(t, p)).rows,
    tx: f => db.transaction(t => f(async (a, b = []) => (await t.query(a, b)).rows)),
    end: () => db.close(),
  };
}
export function db() { return (g.__db ??= make().catch(e => { g.__db = undefined; throw e; })); }
export const q = async (t, p) => (await db()).q(t, p);
export const tx = async f => (await db()).tx(f);
