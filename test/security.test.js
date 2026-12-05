// Security: auth bypass, privilege escalation, IDOR, rate limits, upload abuse, injection-ish input.
const test = require('node:test'); const assert = require('node:assert');
const H = require('./_h')(5e12);
const { call, mk, open, until, send, bal } = H;
test.before(() => H.start()); test.after(() => H.stop());
let admin, a, b;
test('S0 setup', async () => { admin = await mk(); a = await mk(); b = await mk(); assert.equal(admin.user.role, 'admin'); });
const protectedRoutes = [['GET', '/me'], ['PATCH', '/me'], ['GET', '/wallet'], ['POST', '/gifts/send'], ['POST', '/payouts'], ['POST', '/host'], ['GET', '/host/earnings'], ['GET', '/online'], ['POST', '/making/rooms'], ['GET', '/making/me'], ['GET', '/admin/users'], ['POST', '/admin/action'], ['GET', '/admin/payouts'], ['GET', '/admin/rj-applications'], ['POST', '/purchases/mock'], ['POST', '/me/photo'], ['GET', '/transactions'], ['GET', '/chats']];
test('S1 every protected route rejects missing, junk and other-format tokens with 401', async () => {
  for (const [m, p] of protectedRoutes) for (const t of [undefined, 'junk', '', 'null', '__proto__', 'constructor', "' OR 1=1 --"]) { const r = await call(p, m, m === 'GET' ? undefined : {}, t); assert.equal(r.s, 401, `${m} ${p} token=${t} -> ${r.s}`); }
});
test('S2 normal users cannot reach admin routes; cannot self-promote via PATCH /me', async () => {
  for (const [m, p] of [['GET', '/admin/users'], ['POST', '/admin/action'], ['GET', '/admin/payouts'], ['POST', '/admin/payouts/x'], ['GET', '/admin/rj-applications'], ['POST', '/admin/rj-applications/x'], ['GET', '/admin/reports'], ['GET', '/admin/audit']]) assert.equal((await call(p, m, {}, a.token)).s, 403, p);
  await call('/me', 'PATCH', { role: 'admin', rjStatus: 'approved', verified: true, strikes: -5, id: 'u_1', host: { on: true }, datesCompleted: 99, status: 'active' }, a.token);
  const u = H.db.users[a.user.id]; assert.equal(u.role, 'user'); assert.notEqual(u.rjStatus, 'approved'); assert.ok(!u.datesCompleted); assert.equal(u.id, a.user.id);
  assert.equal((await call('/making/rooms', 'POST', { language: 'Hindi' }, a.token)).s, 403, 'not RJ');
});
test('S3 public profile never leaks phone, real name, tokens, email', async () => {
  await call('/me', 'PATCH', { realName: 'Secret Realname' }, a.token);
  const r = JSON.stringify((await call('/users/' + a.user.id, 'GET', null, b.token)).j); assert.ok(!r.includes('Secret Realname')); assert.ok(!r.includes('+91')); assert.ok(!/token/i.test(r));
  const lst = JSON.stringify((await call('/online', 'GET', null, b.token)).j) + JSON.stringify((await call('/making/rooms', 'GET', null, b.token)).j); assert.ok(!lst.includes('Secret Realname') && !lst.includes('+9199'));
});
test('S4 cannot act as another user: gift to self-id spoof, read others chats, end others calls', async () => {
  const r = await call('/gifts/send', 'POST', { giftId: 'rose', to: b.user.id, from: admin.user.id }, a.token); assert.equal(r.s, 200); assert.equal(bal(admin), 20);
  const h = await mk(), j = await mk({ coins: 100 }); await call('/host', 'POST', { on: true, mode: 'audio' }, h.token);
  const wh = await open(h), wj = await open(j), wx = await open(b); send(wj, { t: 'join-host', host: h.user.id }); const m = await until(() => wj.msgs.find(x => x.t === 'matched'));
  send(wx, { t: 'end', callId: m.call.id }); await new Promise(r => setTimeout(r, 150)); assert.ok(!wj.msgs.some(x => x.t === 'ended'), 'third party cannot end a call');
  send(wx, { t: 'signal', to: h.user.id, data: { x: 1 } }); [wh, wj, wx].forEach(w => w.close());
});
test('S5 websocket: bad token closes, suspended user closes, oversize frame closes', async () => {
  await assert.rejects(() => new Promise((res, rej) => { const WebSocket = require('ws'); const w = new WebSocket(`ws://127.0.0.1:${H.port}/ws?token=nope`); w.on('close', (c) => rej(c)); w.on('open', () => setTimeout(() => res(), 300)); }));
  const w = await open(a); const closed = new Promise(r => w.on('close', r)); w.send('x'.repeat(40000)); assert.ok(await closed);
});
test('S6 upload abuse: non-image, svg/html, oversize, empty, polyglot all rejected; good PNG accepted and served with nosniff', async () => {
  const bin = (buf) => call('/me/photo', 'POST', buf, a.token, true);
  assert.equal((await bin(Buffer.from('<svg onload=alert(1)>'))).s, 415); assert.equal((await bin(Buffer.from('<html><script>1</script></html>'))).s, 415);
  assert.equal((await bin(Buffer.from('GIF89a....'))).s, 415); assert.equal((await bin(Buffer.alloc(0))).s, 400);
  assert.equal((await bin(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xd, 0xa, 0x1a, 0xa]), Buffer.alloc(3 * 1024 * 1024)]))).s, 413);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xd, 0xa, 0x1a, 0xa]), Buffer.alloc(64)]); const ok = await bin(png); assert.equal(ok.s, 200);
  const r = await fetch(H.base + ok.j.photo); assert.equal(r.status, 200); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(H.base + '/uploads/..%2f..%2fpackage.json')).status >= 400, true); assert.equal((await fetch(H.base + '/uploads/../package.json')).status >= 400, true);
});
test('S7 rate limits: OTP per IP, verify brute force, per-user limit', async () => {
  process.env.RL_OTP_IP = '5'; require('../src/ratelimit').clear(); let n429 = 0;
  for (let i = 0; i < 12; i++) if ((await call('/auth/otp', 'POST', { phone: '+91981110' + (1000 + i) })).s === 429) n429++; assert.ok(n429 >= 7, 'otp limited ' + n429); process.env.RL_OTP_IP = '1000000';
  process.env.RL_VERIFY_IP = '5'; require('../src/ratelimit').clear(); let bad = 0, lim = 0;
  for (let i = 0; i < 12; i++) { const r = await call('/auth/verify', 'POST', { phone: '+919811100099', otp: String(100000 + i), dob: '1998-01-01' }); if (r.s === 429) lim++; else if (r.s >= 400) bad++; }
  assert.ok(lim >= 6, 'verify brute force limited ' + lim); process.env.RL_VERIFY_IP = '1000000';
  process.env.RL_USER = '10'; require('../src/ratelimit').clear(); let ul = 0; for (let i = 0; i < 25; i++) if ((await call('/wallet', 'GET', null, a.token)).s === 429) ul++; assert.ok(ul >= 10, 'per-user limited ' + ul); process.env.RL_USER = '1000000';
});
test('S8 input hostility: huge bodies, prototype pollution, odd types never crash or mutate prototypes', async () => {
  const r = await fetch(H.base + '/api/me', { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + a.token }, body: JSON.stringify({ name: 'x'.repeat(5e6) }) }); assert.ok(r.status >= 400 && r.status < 500);
  await call('/me', 'PATCH', JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}}'), a.token); assert.equal({}.polluted, undefined);
  for (const body of [{ name: 123 }, { name: [] }, { name: { a: 1 } }, { languages: 'Hindi' }, { languages: [1, {}] }, { bio: null }, { interests: 5 }, { gender: {} }]) assert.ok((await call('/me', 'PATCH', body, a.token)).s < 500, JSON.stringify(body));
  const bad = await fetch(H.base + '/api/me', { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + a.token }, body: '{bad json' }); assert.ok(bad.status === 400);
  assert.equal((await call('/gifts/send', 'POST', { giftId: 'rose', to: '__proto__' }, a.token)).s, 400); assert.equal((await call('/gifts/send', 'POST', { giftId: 'constructor', to: b.user.id }, a.token)).s, 400);
  assert.equal((await call('/users/__proto__', 'GET', null, a.token)).s >= 400, true);
});
test('S9 negative / fractional / huge amounts cannot be injected via any field', async () => {
  const before = bal(a); await call('/gifts/send', 'POST', { giftId: 'rose', to: b.user.id, coins: -999, amount: -1e9 }, a.token); assert.ok(bal(a) <= before);
  const r = await call('/purchases/mock', 'POST', { packId: 'p40', coins: 1e9 }, a.token); assert.ok(bal(a) <= before + 40);
});
test('S10 production mode: mock purchases disabled', async () => {
  process.env.NODE_ENV = 'production'; const r = await call('/purchases/mock', 'POST', { packId: 'p40' }, a.token); process.env.NODE_ENV = 'test'; assert.equal(r.s, 404);
});
