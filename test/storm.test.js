// WebSocket reconnect storms, spike, and call lifecycle under churn.
const test = require('node:test'); const assert = require('node:assert');
const H = require('./_h')(7e12);
const { call, mk, open, until, send, bal } = H;
test.before(() => H.start()); test.after(() => H.stop());
test('W1 reconnect storm: 400 users connect, all reconnect at once 3x; exactly one live socket each, online count right, no leaks', async () => {
  const us = []; for (let i = 0; i < 400; i++) us.push(await mk());
  let ws = await Promise.all(us.map(open)); assert.equal(H.wsm.count(), 400);
  for (let r = 0; r < 3; r++) { const nw = await Promise.all(us.map(open)); await new Promise(r => setTimeout(r, 100)); ws.forEach(w => w.terminate()); ws = nw; }
  await new Promise(r => setTimeout(r, 300)); assert.equal(H.wsm.count(), 400, 'old sockets closing must not drop the new ones');
  assert.equal(H.idx.online.size, 400); ws.forEach(w => w.close()); await until(() => H.wsm.count() === 0); assert.equal(H.idx.online.size, 0);
});
test('W2 call drops mid-way: joiner disconnects, call ends once, billing stops, host free again; reconnect works', async () => {
  const h = await mk(), j = await mk({ coins: 500 }); await call('/host', 'POST', { on: true, mode: 'audio' }, h.token);
  const wh = await open(h); let wj = await open(j); send(wj, { t: 'join-host', host: h.user.id }); await until(() => wj.msgs.find(m => m.t === 'matched'));
  const after1 = bal(j); wj.terminate(); await until(() => wh.msgs.find(m => m.t === 'ended'));
  H.adv(5 * 60000); H.wsm.billingTick(); assert.equal(bal(j), after1, 'no billing after drop');
  wj = await open(j); send(wj, { t: 'join-host', host: h.user.id }); await until(() => wj.msgs.find(m => m.t === 'matched')); assert.equal(bal(j), after1 - 30); wh.close(); wj.close();
});
test('W3 spike: 600 users sign up within one burst, all succeed, unique ids and tokens', async () => {
  const t0 = Date.now(); const rs = await Promise.all(Array.from({ length: 600 }, async (_, i) => { const phone = '+9197' + String(30000000 + i); await call('/auth/otp', 'POST', { phone }); return call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1999-01-01' }); }));
  assert.equal(rs.filter(r => r.s === 200).length, 600); assert.equal(new Set(rs.map(r => r.j.user.id)).size, 600); assert.equal(new Set(rs.map(r => r.j.token)).size, 600);
  console.log('spike 600 signups ms', Date.now() - t0);
});
test('W4 same phone verified twice in parallel gives one account', async () => {
  const phone = '+919712345678'; await call('/auth/otp', 'POST', { phone });
  const rs = await Promise.all(Array.from({ length: 10 }, () => call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1999-01-01' })));
  assert.equal(new Set(rs.filter(r => r.s === 200).map(r => r.j.user.id)).size, 1);
});
test('W5 matchmaking under churn: 200 users random-match concurrently; nobody in two calls, every call has 1 payer, ledger consistent', async () => {
  const us = []; for (let i = 0; i < 200; i++) us.push(await mk({ coins: 100 })); const ws = await Promise.all(us.map(open));
  ws.forEach(w => send(w, { t: 'match', language: 'Hindi', mode: 'audio' })); await new Promise(r => setTimeout(r, 800));
  const calls = Object.values(H.db.rooms).filter(r => r.type === 'connect' && us.some(u => u.user.id === r.joiner)); const seen = new Set();
  for (const c of calls) { assert.ok(!seen.has(c.a) && !seen.has(c.b), 'user in two calls'); seen.add(c.a); seen.add(c.b); }
  assert.equal(calls.length, 100); let paid = 0; for (const u of us) { const b = bal(u); assert.ok(b === 120 || b === 90, 'balance ' + b); if (b === 90) paid++; } assert.equal(paid, 100);
  ws.forEach(w => w.close());
});
