const test = require('node:test'); const assert = require('node:assert');
const http = require('http'); const { app } = require('../src/app'); const WebSocket = require('ws'); const { attach } = require('../src/ws');
let base, server;
test.before(async () => { server = http.createServer(app); attach(server); await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(), 100); });
const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json() }; };
const signup = async (phone, dob = '1999-01-01') => { await call('/auth/otp', 'POST', { phone }); const r = await call('/auth/verify', 'POST', { phone, otp: '123456', dob }); return r; };
let admin, a, b;
test('under-18 blocked, adult ok', async () => {
  admin = (await signup('+919000000001')).j; assert.equal(admin.user.role, 'admin');
  const k = await signup('+919000000002', '2015-01-01'); assert.equal(k.s, 403);
  a = (await signup('+919000000003')).j; b = (await signup('+919000000004')).j;
  await call('/me', 'PATCH', { languages: ['Hindi'] }, a.token); await call('/me', 'PATCH', { languages: ['Hindi'] }, b.token);
});
test('gift flow moves coins and diamonds via ledger', async () => {
  await call('/purchases/mock', 'POST', { packId: 'p200' }, a.token);
  const g = await call('/gifts/send', 'POST', { giftId: 'rocket', to: b.user.id }, a.token); assert.equal(g.s, 200);
  const wa = (await call('/wallet', 'GET', null, a.token)).j, wb = (await call('/wallet', 'GET', null, b.token)).j;
  assert.equal(wa.coins, 20 + 200 - 100); assert.equal(wb.diamonds, 60);
  assert.equal((await call('/gifts/send', 'POST', { giftId: 'crown', to: b.user.id }, a.token)).s, 402);
});
test('payout needs KYC and minimum', async () => {
  assert.equal((await call('/payouts', 'POST', { upi: 'x@upi' }, b.token)).s, 403);
  await call('/kyc', 'POST', { pan: 'ABCDE1234F', fullName: 'B' }, b.token);
  assert.equal((await call('/payouts', 'POST', { upi: 'x@upi' }, b.token)).s, 400);
});
test('radio: speaker limit and approval', async () => {
  const r = (await call('/rooms', 'POST', { type: 'radio', title: 'Late night', language: 'Hindi' }, a.token)).j;
  await call(`/rooms/${r.id}/join`, 'POST', null, b.token); await call(`/rooms/${r.id}/speak-request`, 'POST', null, b.token);
  assert.equal((await call(`/rooms/${r.id}/approve/${b.user.id}`, 'POST', null, b.token)).s, 403);
  assert.equal((await call(`/rooms/${r.id}/approve/${b.user.id}`, 'POST', null, a.token)).s, 200);
});
test('moderation: bad text blocked, report -> suspend -> login blocked', async () => {
  assert.equal((await call('/ai/chat', 'POST', { text: 'abuse1' }, a.token)).s, 400);
  await call('/reports', 'POST', { targetId: b.user.id, reason: 'abuse' }, a.token);
  const q = (await call('/admin/reports', 'GET', null, admin.token)).j; assert.equal(q.length, 1);
  assert.equal((await call('/admin/reports', 'GET', null, a.token)).s, 403);
  await call('/admin/action', 'POST', { userId: b.user.id, action: 'suspend', reportId: q[0].id }, admin.token);
  assert.equal((await call('/me', 'GET', null, b.token)).s, 403);
});
test('ws matchmaking pairs same language', async () => {
  const c = (await signup('+919000000005')).j, d = (await signup('+919000000006')).j;
  for (const x of [c, d]) await call('/purchases/mock', 'POST', { packId: 'p200' }, x.token);
  const open = (t) => new Promise(r => { const w = new WebSocket(base.replace('http', 'ws') + '/ws?token=' + t); w.on('open', () => r(w)); });
  const w1 = await open(c.token), w2 = await open(d.token);
  const got = new Promise(r => { let n = 0; for (const w of [w1, w2]) w.on('message', m => { if (JSON.parse(m).t === 'matched' && ++n === 2) r(); }); });
  w1.send(JSON.stringify({ t: 'match', language: 'Tamil', mode: 'audio' })); setTimeout(() => w2.send(JSON.stringify({ t: 'match', language: 'Tamil', mode: 'audio' })), 100);
  await got; w1.close(); w2.close();
});
