// PostgreSQL persistence. The server keeps the working set in memory (fast, indexed) and writes changes to Postgres
// in small batched transactions (default every 1s, flushed on shutdown). On boot everything is loaded back.
// Limits: one app process owns the data (do not run two writers against one database), and a crash can lose up to one flush interval.
// To scale past that, move the hot paths to direct SQL (the schema in migrations/ already supports it).
const store = require('./store');
const { migrate } = require('./migrate');
const num = (id) => Number(String(id).split('_')[1]) || 0;
const BATCH = 400;

async function batched(c, table, cols, rows, conflict) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const part = rows.slice(i, i + BATCH); const params = []; const vals = part.map(r => '(' + r.map(v => { params.push(v); return '$' + params.length; }).join(',') + ')');
    await c.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${vals.join(',')} ${conflict}`, params);
  }
}
const DOCS = { rooms: () => Object.values(store.db.rooms), making: () => Object.values(store.db.making || {}), hostChats: () => Object.values(store.db.hostChats || {}), dates: () => store.db.dates || [], gifts: () => store.db.gifts, reports: () => store.db.reports, actions: () => store.db.actions, payouts: () => store.db.payouts, bookings: () => store.db.bookings, creators: () => store.db.creators, rjApps: () => store.db.rjApps || [] };
const docKey = (coll, r) => coll === 'creators' ? r.userId : r.id;

async function init(pool) {
  await migrate(pool);
  const q = async (sql) => (await pool.query(sql)).rows;
  const data = { users: {}, tokens: {}, ledger: [], messages: [], follows: [], friends: [], blocks: [], rooms: {}, making: {}, hostChats: {}, dates: [], gifts: [], reports: [], actions: [], payouts: [], bookings: [], creators: [], rjApps: [], daily: {}, kyc: {}, seq: 1 };
  for (const r of await q('SELECT data FROM users ORDER BY n')) data.users[r.data.id] = r.data;
  for (const r of await q('SELECT token, user_id FROM tokens')) data.tokens[r.token] = r.user_id;
  for (const r of await q('SELECT * FROM ledger ORDER BY n')) data.ledger.push({ id: r.id, userId: r.user_id, currency: r.currency, amount: Number(r.amount), reason: r.reason, ref: r.ref, ts: Number(r.ts) });
  for (const r of await q('SELECT * FROM messages ORDER BY n')) data.messages.push({ id: r.id, from: r.from_id, to: r.to_id, text: r.body, paid: r.paid, ts: Number(r.ts) });
  for (const t of ['follows', 'friends', 'blocks']) for (const r of await q(`SELECT a, b FROM ${t}`)) data[t].push({ a: r.a, b: r.b });
  for (const r of await q('SELECT coll, id, data FROM docs ORDER BY coll, updated_at, id')) {
    if (r.coll === 'meta') { if (r.id === 'seq') data.seq = r.data.v; }
    else if (r.coll === 'daily') data.daily[r.id] = r.data.v;
    else if (r.coll === 'kyc') data.kyc[r.id] = r.data;
    else if (r.coll === 'rooms' || r.coll === 'making' || r.coll === 'hostChats') data[r.coll][r.id] = r.data;
    else if (data[r.coll]) data[r.coll].push(r.data);
  }
  for (const k of ['gifts', 'actions', 'dates']) data[k].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  store.hydrate(data);

  // Change tracking: append-only collections use a length pointer, mutable ones a per-row JSON hash.
  const ptr = { ledger: data.ledger.length, messages: data.messages.length, follows: data.follows.length, friends: data.friends.length, blocks: data.blocks.length };
  const hashes = new Map(); const hset = (k, v) => hashes.set(k, v);
  for (const u of Object.values(data.users)) hset('users|' + u.id, JSON.stringify(u));
  for (const coll of Object.keys(DOCS)) for (const r of DOCS[coll]()) hset(coll + '|' + docKey(coll, r), JSON.stringify(r));
  for (const [k, v] of Object.entries(data.daily)) hset('daily|' + k, JSON.stringify({ v })); for (const [k, v] of Object.entries(data.kyc)) hset('kyc|' + k, JSON.stringify(v));
  hset('meta|seq', JSON.stringify({ v: data.seq }));
  const knownTokens = new Set(Object.keys(data.tokens));

  async function write() {
    const db = store.db; const c = await pool.connect();
    const commit = { ptr: {}, hashes: [], tokens: null };
    try {
      await c.query('BEGIN');
      const urows = []; for (const u of Object.values(db.users)) { const h = JSON.stringify(u); if (hashes.get('users|' + u.id) !== h) { urows.push([u.id, num(u.id), u.phone, u.role || 'user', u.status || 'active', h]); commit.hashes.push(['users|' + u.id, h]); } }
      await batched(c, 'users', ['id', 'n', 'phone', 'role', 'status', 'data'], urows, 'ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, status = EXCLUDED.status, data = EXCLUDED.data, updated_at = now()');
      const add = Object.keys(db.tokens).filter(t => !knownTokens.has(t)); const del = [...knownTokens].filter(t => !(t in db.tokens));
      await batched(c, 'tokens', ['token', 'user_id'], add.map(t => [t, db.tokens[t]]), 'ON CONFLICT (token) DO NOTHING');
      for (let i = 0; i < del.length; i += BATCH) { const part = del.slice(i, i + BATCH); await c.query(`DELETE FROM tokens WHERE token IN (${part.map((_, k) => '$' + (k + 1)).join(',')})`, part); }
      commit.tokens = { add, del };
      const app = (name, table, cols, map, conflict) => { const rows = db[name].slice(ptr[name]).map(map); commit.ptr[name] = db[name].length; return batched(c, table, cols, rows, conflict); };
      await app('ledger', 'ledger', ['id', 'n', 'user_id', 'currency', 'amount', 'reason', 'ref', 'ts'], e => [e.id, num(e.id), e.userId, e.currency, e.amount, e.reason, e.ref, e.ts], 'ON CONFLICT (id) DO NOTHING');
      await app('messages', 'messages', ['id', 'n', 'from_id', 'to_id', 'body', 'paid', 'ts'], m => [m.id, num(m.id), m.from, m.to, m.text, !!m.paid, m.ts], 'ON CONFLICT (id) DO NOTHING');
      for (const t of ['follows', 'friends', 'blocks']) await app(t, t, ['a', 'b'], f => [f.a, f.b], 'ON CONFLICT (a, b) DO NOTHING');
      const docs = [];
      const push = (coll, id, val) => { const h = JSON.stringify(val); if (hashes.get(coll + '|' + id) !== h) { docs.push([coll, String(id), h]); commit.hashes.push([coll + '|' + id, h]); } };
      for (const coll of Object.keys(DOCS)) for (const r of DOCS[coll]()) push(coll, docKey(coll, r), r);
      for (const [k, v] of Object.entries(db.daily)) push('daily', k, { v }); // daily stored as {v}, hashed on the wrapper below
      for (const [k, v] of Object.entries(db.kyc)) push('kyc', k, v);
      push('meta', 'seq', { v: db.seq });
      await batched(c, 'docs', ['coll', 'id', 'data'], docs, 'ON CONFLICT (coll, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()');
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    Object.assign(ptr, commit.ptr); for (const [k, h] of commit.hashes) hset(k, h);
    for (const t of commit.tokens.add) knownTokens.add(t); for (const t of commit.tokens.del) knownTokens.delete(t);
  }
  store.setDriver({ write, close: () => pool.end(), ping: () => pool.query('SELECT 1') });
  return { write };
}
module.exports = { init };
