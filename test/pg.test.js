// Postgres persistence, tested against pg-mem (in-memory Postgres emulator): write through, restart (hydrate), compare.
const test = require('node:test'); const assert = require('node:assert');
const http = require('http'); const { newDb, DataType } = require('pg-mem');
process.env.RL_OTP_IP = '100000'; process.env.RL_VERIFY_IP = '100000'; process.env.SAVE_INTERVAL_MS = '50';
let T = 3e12; global.__fakeNow = () => T;
const store = require('../src/store'); const { app } = require('../src/app'); const ledger = require('../src/ledger'); const making = require('../src/making'); const { migrate } = require('../src/migrate');
const mem = newDb({ noAstCoverageCheck: true }); mem.public.registerFunction({ name: 'now', returns: DataType.timestamptz, implementation: () => new Date(), impure: true }); const { Pool } = mem.adapters.createPg(); const pool = new Pool();
let base, server;
test.before(async () => { server = http.createServer(app); await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(), 100); });
const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let n = 0; const mk = async (gender) => { const phone = '+9194' + String(30000000 + ++n); await call('/auth/otp', 'POST', { phone }); const r = await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' }); await call('/me', 'PATCH', { name: 'Nick' + n, realName: 'Real ' + n, languages: ['Hindi'], ...(gender ? { gender } : {}) }, r.j.token); return { ...r.j, phone }; };
const snapshot = () => JSON.parse(JSON.stringify(store.db));

test('migrations are idempotent and create the schema', async () => {
  const { init } = require('../src/persist-pg');
  assert.deepEqual(await migrate(pool), ['001_init.sql']); assert.deepEqual(await migrate(pool), []);
  const t = (await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")).rows.map(r => r.table_name);
  for (const x of ['users', 'tokens', 'ledger', 'messages', 'follows', 'friends', 'blocks', 'docs', 'schema_migrations']) assert.ok(t.includes(x), x);
  await init(pool);
});
let before, tokenA, userA, userB;
test('app state written to Postgres survives a restart (reload from DB)', async () => {
  const admin = await mk('female'); const a = await mk('male'), b = await mk('female'); tokenA = a.token; userA = a.user.id; userB = b.user.id;
  await call('/purchases/mock', 'POST', { packId: 'p200' }, a.token); await call('/gifts/send', 'POST', { giftId: 'rocket', to: b.user.id }, a.token);
  await call(`/follow/${b.user.id}`, 'POST', null, a.token); await call(`/blocks/${admin.user.id}`, 'POST', null, b.token);
  await call('/daily/claim', 'POST', null, a.token); await call('/me/photo', 'DELETE', null, a.token);
  const rj = await mk('male'); store.db.users[rj.user.id].rjStatus = 'approved';
  const r = (await call('/making/rooms', 'POST', { language: 'Hindi' }, rj.token)).j; await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, a.token); await call(`/making/${r.id}/join`, 'POST', { seat: 'girl' }, b.token); T += 300001; making.tick();
  const m = { id: store.id('m'), from: a.user.id, to: b.user.id, text: 'hello there', paid: true, ts: T }; store.db.messages.push(m); store.indexMsg(m); store.save();
  await call('/reports', 'POST', { targetId: b.user.id, reason: 'r' }, a.token);
  await store.flush(); await new Promise(r => setTimeout(r, 120)); await store.flush();
  before = snapshot();
  const cnt = async (t) => Number((await pool.query(`SELECT count(*) c FROM ${t}`)).rows[0].c);
  assert.equal(await cnt('users'), Object.keys(before.users).length); assert.equal(await cnt('ledger'), before.ledger.length); assert.equal(await cnt('messages'), 1);
  assert.equal(await cnt('follows'), 1); assert.equal(await cnt('blocks'), 1); assert.equal(await cnt('tokens'), Object.keys(before.tokens).length);
  // simulate a new process: wipe memory and load from the database
  store.hydrate({ users: {}, tokens: {}, rooms: {}, messages: [], ledger: [], gifts: [], reports: [], actions: [], payouts: [], bookings: [], creators: [], friends: [], follows: [], daily: {}, blocks: [], kyc: {}, seq: 1 });
  assert.equal(Object.keys(store.db.users).length, 0);
  await require('../src/persist-pg').init(pool);
  const after = snapshot();
  assert.deepEqual(after.users, before.users); assert.deepEqual(after.tokens, before.tokens); assert.deepEqual(after.ledger, before.ledger);
  assert.deepEqual(after.messages, before.messages); assert.deepEqual(after.follows, before.follows); assert.deepEqual(after.blocks, before.blocks);
  assert.deepEqual(after.making, before.making); assert.deepEqual(after.dates, before.dates); assert.deepEqual(after.reports, before.reports); assert.deepEqual(after.gifts, before.gifts); assert.deepEqual(after.daily, before.daily); assert.equal(after.seq, before.seq);
});
test('after reload: sessions, balances, follower counts, chat history and indexes work; no duplicate writes', async () => {
  assert.equal((await call('/me', 'GET', null, tokenA)).s, 200); // old bearer token still valid
  assert.equal((await call('/me', 'GET', null, tokenA)).j.coins, ledger.balance(userA, 'coins')); assert.equal(ledger.balance(userB, 'diamonds'), 60);
  assert.equal((await call(`/users/${userB}`, 'GET', null, tokenA)).j.followers, 1);
  assert.equal((await call(`/chats/${userB}`, 'GET', null, tokenA)).j.length, 1);
  assert.equal((await call('/making/me', 'GET', null, tokenA)).j.datesCompleted, 1);
  assert.equal((await call('/daily/claim', 'POST', null, tokenA)).s, 400); // daily claim time was restored
  const p = '+919400000000'; await call('/auth/otp', 'POST', { phone: p }); const nu = (await call('/auth/verify', 'POST', { phone: p, otp: '123456', dob: '1999-01-01' })).j;
  assert.ok(!(Object.keys(before.users).includes(nu.user.id))); // sequence continued, no id reuse
  await call('/auth/verify', 'POST', { phone: p, otp: '123456' }); assert.equal(Object.values(store.db.users).filter(u => u.phone === p).length, 1);
  await store.flush(); await new Promise(r => setTimeout(r, 120)); await store.flush();
  const dup = await pool.query('SELECT count(*) c FROM ledger'); assert.equal(Number(dup.rows[0].c), store.db.ledger.length);
});
test('logout deletes the token row', async () => {
  const u = await mk('male'); await store.flush(); await new Promise(r => setTimeout(r, 120)); await store.flush();
  assert.equal((await pool.query('SELECT 1 FROM tokens WHERE token=$1', [u.token])).rows.length, 1);
  await call('/me', 'DELETE', null, u.token); await store.flush(); await new Promise(r => setTimeout(r, 120)); await store.flush();
  assert.equal((await pool.query('SELECT 1 FROM tokens WHERE token=$1', [u.token])).rows.length, 0);
});
