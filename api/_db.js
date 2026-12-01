// Accés a la base de dades.
// - Si DATABASE_URL és de Neon (host *.neon.tech): neon() per HTTP, com sempre.
// - Si no (Postgres normal, p. ex. al VPS): `pg` amb un pool de connexions i EXACTAMENT la mateixa interfície que
//   neon() 0.10: sql`...` (consulta mandrosa: s'executa en fer-ne await/then), sql(text, params, opts),
//   sql.transaction([...]); el resultat és l'array de files (objectes) i els tipus es llegeixen amb els mateixos
//   analitzadors de pg-types (int8/numeric com a text, timestamptz com a Date, json ja analitzat...).
//   Els paràmetres es preparen igual que neon (prepareValue de pg; els Buffer com a bytea en hex) i sempre amb el
//   protocol estès, com fa neon (una sola sentència per consulta).
import { neon } from '@neondatabase/serverless';
import pg from 'pg';
import pgUtils from 'pg/lib/utils.js';

export const isNeonUrl = url => {
  try { return /(^|\.)neon\.tech$/i.test(new URL(url).hostname); } catch { return /neon\.tech/i.test(String(url || '')); }
};

const ISO = { ReadUncommitted: 'READ UNCOMMITTED', ReadCommitted: 'READ COMMITTED', RepeatableRead: 'REPEATABLE READ', Serializable: 'SERIALIZABLE' };
const TXERR = 'transaction() expects an array of queries, or a function returning an array of queries';

function pgSql(url, defaults = {}) {
  const pool = new pg.Pool({ connectionString: url, max: +process.env.PG_POOL_MAX || 10, idleTimeoutMillis: 30000 });
  // una connexió inactiva que cau no ha de tombar el procés
  pool.on('error', e => console.error('[db] error en una connexió inactiva:', e && e.message));
  const prep = v => { const x = pgUtils.prepareValue(v); return Buffer.isBuffer(x) ? '\\x' + x.toString('hex') : x; };
  const pick = (o, k) => (o && o[k] !== undefined ? o[k] : defaults[k]);
  const shape = (r, o) => {
    const arrayMode = !!pick(o, 'arrayMode'), full = !!pick(o, 'fullResults');
    if (!full) return r.rows;
    r.rowAsArray = arrayMode; return r;
  };
  const run = (client, q, o) => client.query({ text: q.query, values: q.params, queryMode: 'extended',
    rowMode: pick(o, 'arrayMode') ? 'array' : undefined, types: o && o.types }).then(r => shape(r, o), e => {
    // mateix nom d'error que neon (mateixos camps: code, detail, constraint...)
    if (e && e.name === 'error' && e.code) e.name = 'NeonDbError';
    throw e;
  });
  const lazy = (q, o) => ({
    [Symbol.toStringTag]: 'NeonQueryPromise', parameterizedQuery: q, opts: o,
    then: (a, b) => run(pool, q, o).then(a, b),
    catch: a => run(pool, q, o).catch(a),
    finally: a => run(pool, q, o).finally(a),
  });
  function sql(strings, ...vals) {
    let text, opts;
    if (typeof strings === 'string') { text = strings; opts = vals[1]; vals = vals[0] ?? []; }
    else { text = ''; for (let i = 0; i < strings.length; i++) { text += strings[i]; if (i < vals.length) text += '$' + (i + 1); } }
    return lazy({ query: text, params: vals.map(prep) }, opts);
  }
  sql.transaction = async (qs, txOpts) => {
    if (typeof qs === 'function') qs = qs(sql);
    if (!Array.isArray(qs)) throw new Error(TXERR);
    qs.forEach(q => { if (!q || q[Symbol.toStringTag] !== 'NeonQueryPromise') throw new Error(TXERR); });
    const iso = pick(txOpts, 'isolationLevel'), ro = pick(txOpts, 'readOnly'), df = pick(txOpts, 'deferrable');
    const begin = 'BEGIN' + (iso ? ' ISOLATION LEVEL ' + (ISO[iso] || iso) : '') + (ro === true ? ' READ ONLY' : ro === false ? ' READ WRITE' : '')
      + (df === true ? ' DEFERRABLE' : df === false ? ' NOT DEFERRABLE' : '');
    const client = await pool.connect();
    try {
      await client.query(begin);
      const out = [];
      for (const q of qs) out.push(await run(client, q.parameterizedQuery, { ...(txOpts || {}), ...(q.opts || {}) }));
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally { client.release(); }
  };
  sql.pool = pool;
  return sql;
}

export function makeSql(url = process.env.DATABASE_URL) {
  // sense URL (o amb una URL no vàlida) es deixa que neon() doni el mateix error de sempre
  if (!url || isNeonUrl(url)) return neon(url);
  try { new URL(url); } catch { return neon(url); }
  return pgSql(url);
}
