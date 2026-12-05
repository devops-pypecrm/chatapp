// In-memory store with indexes and debounced async JSON snapshot. Swap for PostgreSQL/Redis (see docs/ARCHITECTURE.md).
const fs = require('fs');
const FILE = process.env.DATA_FILE || null;
const db = { users: {}, tokens: {}, otps: {}, rooms: {}, messages: [], ledger: [], gifts: [], reports: [], actions: [], payouts: [], bookings: [], creators: [], friends: [], follows: [], daily: {}, blocks: [], kyc: {}, seq: 1 };
if (FILE && fs.existsSync(FILE)) Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf8')));
const id = (p) => `${p}_${db.seq++}`;

// Indexes (derived, never persisted; rebuilt on load).
const idx = { byPhone: new Map(), bal: new Map(), txs: new Map(), followers: new Map(), following: new Map(), followSet: new Set(), userMsgs: new Map(), threads: new Map(), friendSet: new Set(), blockSet: new Set(), online: new Set(), paidCnt: new Map() };
const inc = (m, k, d = 1) => m.set(k, (m.get(k) || 0) + d);
const push = (m, k, v) => { let a = m.get(k); if (!a) m.set(k, a = []); a.push(v); };
const tkey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const MAX_TX = 200, MAX_THREAD = 1000;
function indexUser(u) { idx.byPhone.set(u.phone, u); }
function indexLedger(e) { inc(idx.bal, e.userId + '|' + e.currency, e.amount); const a = idx.txs.get(e.userId) || []; a.push(e); if (a.length > MAX_TX) a.shift(); idx.txs.set(e.userId, a); }
function indexFollow(f) { const k = f.a + '>' + f.b; if (idx.followSet.has(k)) return false; idx.followSet.add(k); inc(idx.following, f.a); inc(idx.followers, f.b); return true; }
function indexMsg(m) { if (m.paid) inc(idx.paidCnt, m.from + '>' + m.to); push(idx.userMsgs, m.from, m); push(idx.userMsgs, m.to, m); const k = tkey(m.from, m.to); push(idx.threads, k, m); const t = idx.threads.get(k); if (t.length > MAX_THREAD) t.shift(); }
// Id-keyed maps have no prototype, so ids like '__proto__' or 'constructor' can never resolve to inherited objects.
const MAPS = ['users', 'tokens', 'otps', 'rooms', 'daily', 'kyc', 'making', 'hostChats'];
function rebuild() {
  for (const k of MAPS) db[k] = Object.assign(Object.create(null), db[k] || {});
  for (const k of Object.keys(idx)) idx[k].clear();
  for (const u of Object.values(db.users)) indexUser(u);
  for (const e of db.ledger) indexLedger(e);
  for (const f of db.follows) indexFollow(f);
  for (const m of db.messages) indexMsg(m);
  for (const b of db.blocks) { idx.blockSet.add(b.a + '>' + b.b); }
  for (const f of db.friends) idx.friendSet.add(f.a + '>' + f.b);
}
rebuild();
// Replace the whole dataset (used when loading from Postgres).
function hydrate(data) { for (const k of Object.keys(db)) delete db[k]; Object.assign(db, data); rebuild(); }
let driver = null; const setDriver = (d) => { driver = d; };

// Debounced async persistence: at most one write per interval, never blocks the event loop on disk I/O.
let dirty = false, writing = false, timer = null;
const SAVE_MS = Number(process.env.SAVE_INTERVAL_MS || 5000);
const saveMs = () => driver ? Number(process.env.SAVE_INTERVAL_MS || 1000) : SAVE_MS;
async function flush() {
  if ((!FILE && !driver) || writing || !dirty) return; writing = true; dirty = false;
  try { if (driver) await driver.write(); else { const tmp = FILE + '.tmp'; await fs.promises.writeFile(tmp, JSON.stringify(db)); await fs.promises.rename(tmp, FILE); } }
  catch (e) { dirty = true; console.error('save failed', e.message); }
  writing = false; if (dirty) schedule();
}
function schedule() { if (timer) return; timer = setTimeout(() => { timer = null; flush(); }, saveMs()); timer.unref(); }
const save = () => { if (FILE || driver) { dirty = true; schedule(); } };
const flushSync = () => { if (FILE && !driver && dirty) { fs.writeFileSync(FILE, JSON.stringify(db)); dirty = false; } };
// Graceful shutdown: write pending changes (file or Postgres), then exit.
async function shutdown() { try { if (driver) { for (let i = 0; i < 50 && writing; i++) await new Promise(r => setTimeout(r, 100)); dirty = true; writing = false; await flush(); await driver.close(); } else flushSync(); } catch (e) { console.error('shutdown flush failed', e.message); } process.exit(0); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
const dbPing = async () => { if (!driver) return null; await driver.ping(); return true; };
module.exports = { dbPing, hydrate, setDriver, db, id, save, idx, indexUser, indexLedger, indexFollow, indexMsg, tkey, flush, flushSync };
