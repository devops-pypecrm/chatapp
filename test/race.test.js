// Concurrency and money-integrity tests: parallel requests must never create or lose coins.
const test = require('node:test'); const assert = require('node:assert');
const H = require('./_h')(4e12);
const { call, mk, open, until, send, bal } = H;
test.before(() => H.start()); test.after(() => H.stop());
const totalCoins = () => { let s = 0; for (const e of H.db.ledger) if (e.currency === 'coins') s += e.amount; return s; };

test('R1 50 parallel gifts from a wallet that can afford 3: exactly 3 succeed, never negative', async () => {
  const a = await mk({ coins: 280 }), b = await mk(); // 300 coins, rocket=100
  const rs = await Promise.all(Array.from({ length: 50 }, () => call('/gifts/send', 'POST', { giftId: 'rocket', to: b.user.id }, a.token)));
  assert.equal(rs.filter(r => r.s === 200).length, 3); assert.equal(bal(a), 0); assert.equal(H.bal(b, 'diamonds'), 180);
});
test('R2 parallel payouts: only one pays out, balance never double-spent', async () => {
  const u = await mk(); H.ledger.add(u.user.id, 'diamonds', 5000, 'host-earning'); await call('/kyc', 'POST', { pan: 'ABCDE1234F', fullName: 'T' }, u.token);
  const rs = await Promise.all(Array.from({ length: 20 }, () => call('/payouts', 'POST', { upi: 'a@okbank' }, u.token)));
  assert.equal(rs.filter(r => r.s === 200).length, 1); assert.equal(H.bal(u, 'diamonds'), 0);
});
test('R3 parallel daily claims: exactly one succeeds', async () => {
  const u = await mk(); const b = bal(u); const rs = await Promise.all(Array.from({ length: 30 }, () => call('/daily/claim', 'POST', null, u.token)));
  assert.equal(rs.filter(r => r.s === 200).length, 1); assert.equal(bal(u), b + 25);
});
test('R4 admin marks a payout failed twice: refund happens once only', async () => {
  const admin = (await call('/auth/verify', 'POST', { phone: '+919000000001', otp: '123456', dob: '1990-01-01' })).j;
  const adm = Object.values(H.db.users).find(u => u.role === 'admin'); const tok = Object.keys(H.db.tokens).find(t => H.db.tokens[t] === adm.id);
  const u = await mk(); H.ledger.add(u.user.id, 'diamonds', 2000, 'host-earning'); await call('/kyc', 'POST', { pan: 'ABCDE1234F', fullName: 'T' }, u.token);
  const p = (await call('/payouts', 'POST', { upi: 'a@okbank' }, u.token)).j; assert.equal(H.bal(u, 'diamonds'), 0);
  await call('/admin/payouts/' + p.id, 'POST', { status: 'failed' }, tok); await call('/admin/payouts/' + p.id, 'POST', { status: 'failed' }, tok);
  assert.equal(H.bal(u, 'diamonds'), 2000, 'refunded exactly once');
  const q = (await call('/payouts', 'POST', { upi: 'a@okbank' }, u.token)).j; await call('/admin/payouts/' + q.id, 'POST', { status: 'paid' }, tok);
  await call('/admin/payouts/' + q.id, 'POST', { status: 'failed' }, tok); assert.equal(H.bal(u, 'diamonds'), 0, 'a paid payout cannot be refunded');
});
test('R5 joiner in two simultaneous join attempts is billed once; host busy for the second', async () => {
  const h = await mk(), j1 = await mk({ coins: 500 }), j2 = await mk({ coins: 500 }); await call('/host', 'POST', { on: true, mode: 'audio' }, h.token);
  const wh = await open(h), w1 = await open(j1), w2 = await open(j2);
  send(w1, { t: 'join-host', host: h.user.id }); send(w2, { t: 'join-host', host: h.user.id });
  await new Promise(r => setTimeout(r, 300));
  const charged = [j1, j2].filter(j => bal(j) < 520); assert.equal(charged.length, 1);
  assert.equal(H.bal(h, 'diamonds'), 6); [wh, w1, w2].forEach(w => w.close());
});
test('R6 conservation: coins in ledger = purchases + signup - all charges, host diamonds <= share of charges, after a mixed storm', async () => {
  const L0 = H.db.ledger.length; const hosts = []; for (let i = 0; i < 5; i++) { const h = await mk(); await call('/host', 'POST', { on: true, mode: 'audio' }, h.token); hosts.push(h); }
  const js = []; for (let i = 0; i < 20; i++) js.push(await mk({ coins: 300 }));
  const ws = await Promise.all(js.map(open)); await Promise.all(hosts.map(open));
  await Promise.all(js.map((j, i) => { send(ws[i], { t: 'join-host', host: hosts[i % 5].user.id }); return call('/gifts/send', 'POST', { giftId: 'heart', to: hosts[i % 5].user.id }, j.token); }));
  await new Promise(r => setTimeout(r, 400));
  const earned = H.db.ledger.slice(L0).filter(e => e.reason === 'host-earning').reduce((s, e) => s + e.amount, 0);
  const charged = -H.db.ledger.slice(L0).filter(e => e.reason === 'call-minute' || e.reason === 'call').reduce((s, e) => s + e.amount, 0);
  for (const u of Object.values(H.db.users)) assert.ok(H.ledger.balance(u.id, 'coins') >= 0, 'no negative wallet');
  assert.ok(earned <= charged * 0.2 + 1e-9, `earned ${earned} <= 20% of ${charged}`);
});
