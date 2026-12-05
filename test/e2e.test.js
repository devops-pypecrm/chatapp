// End-to-end user journeys across REST + WebSocket.
const test = require('node:test'); const assert = require('node:assert');
const H = require('./_h')(3e12);
const { call, mk, open, until, send, bal, db } = H;
test.before(() => H.start()); test.after(() => H.stop());
let admin; let host, joiner, girl, boy;

test('J1 signup: OTP, wrong OTP refused, profile, nickname rule, config', async () => {
  const phone = '+919811100001'; assert.equal((await call('/auth/otp', 'POST', { phone })).s, 200);
  assert.equal((await call('/auth/verify', 'POST', { phone, otp: '000000', dob: '1998-05-05' })).s >= 400, true);
  const r = await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' }); assert.equal(r.s, 200); admin = r.j;
  assert.equal(admin.user.role, 'admin');
  assert.equal((await call('/auth/verify', 'POST', { phone: '+919811100002', otp: '123456', dob: '2015-05-05' })).s >= 400, true, 'under 18 refused');
  const cfg = await call('/config'); assert.equal(cfg.j.hostSharePct, 20);
  const me = await call('/me', 'PATCH', { name: 'Asha', languages: ['Hindi'], gender: 'female' }, admin.token); assert.equal(me.s, 200);
});
test('J2 daily coins claim once per 24h', async () => {
  const u = await mk(); const before = bal(u);
  assert.equal((await call('/daily/claim', 'POST', null, u.token)).s, 200); assert.equal(bal(u), before + 25);
  assert.equal((await call('/daily/claim', 'POST', null, u.token)).s, 400); assert.equal(bal(u), before + 25);
});
test('J3 host mode -> join -> billed call -> host earnings -> payout flow', async () => {
  host = await mk({ coins: 0 }); joiner = await mk({ coins: 200 });
  assert.equal((await call('/host', 'POST', { on: true, mode: 'audio' }, host.token)).s, 200);
  const wh = await open(host), wj = await open(joiner);
  assert.ok((await call('/online', 'GET', null, joiner.token)).j.some(x => x.id === host.user.id), 'host listed');
  send(wj, { t: 'join-host', host: host.user.id }); const st = await until(() => wj.msgs.find(m => m.t === 'matched' || m.t === 'call-start' || m.callId));
  const before = bal(joiner); assert.equal(before, 190, 'first minute charged to joiner at start: ' + before);
  assert.equal(bal(host), 20, 'host coins untouched'); assert.ok(H.bal(host, 'diamonds') >= 6);
  wj.close(); wh.close(); await new Promise(r => setTimeout(r, 100));
  const e = await call('/host/earnings', 'GET', null, host.token); assert.equal(e.s, 200); assert.ok(e.j.diamonds >= 6);
});
test('J4 withdraw: needs KYC, UPI format, minimum, then pending payout; admin pays; balance cleared', async () => {
  const u = await mk(); H.ledger.add(u.user.id, 'diamonds', 1500, 'host-earning');
  assert.equal((await call('/payouts', 'POST', { upi: 'a@upi' }, u.token)).s, 403);
  assert.equal((await call('/kyc', 'POST', { pan: 'BAD', fullName: 'X' }, u.token)).s, 400);
  assert.equal((await call('/kyc', 'POST', { pan: 'ABCDE1234F', fullName: 'Test User' }, u.token)).s, 200);
  assert.equal((await call('/payouts', 'POST', { upi: 'not a upi' }, u.token)).s, 400);
  const p = await call('/payouts', 'POST', { upi: 'test@okbank' }, u.token); assert.equal(p.s, 200); assert.equal(p.j.inr, 150); assert.equal(H.bal(u,'diamonds'), 0); assert.equal((await call('/payouts','POST',{upi:'test@okbank'},u.token)).s, 400);
});
test('J5 gifts: sender pays, receiver earns 60%, platform keeps 40%, no self gift, no overspend', async () => {
  const a = await mk({ coins: 100 }), b = await mk();
  assert.equal((await call('/gifts/send', 'POST', { giftId: 'rocket', to: b.user.id }, a.token)).s, 200);
  assert.equal(bal(a), 20 + 100 - 100); assert.equal(H.bal(b, 'diamonds'), 60);
  assert.equal((await call('/gifts/send', 'POST', { giftId: 'rocket', to: b.user.id }, a.token)).s, 402);
  assert.equal((await call('/gifts/send', 'POST', { giftId: 'rose', to: a.user.id }, a.token)).s, 400);
});
test('J6 block + report: blocked user cannot DM and disappears from online; report filed; admin suspends; suspended cannot act', async () => {
  const a = await mk(), b = await mk(); await call('/host', 'POST', { on: true, mode: 'audio' }, b.token);
  const wa = await open(a), wb = await open(b);
  await call('/blocks/' + b.user.id, 'POST', null, a.token);
  send(wa, { t: 'dm', to: b.user.id, text: 'hi' }); assert.equal((await until(() => wa.msgs.find(m => m.t === 'error'))).error, 'blocked');
  assert.ok(!(await call('/online', 'GET', null, a.token)).j.some(x => x.id === b.user.id));
  assert.equal((await call('/reports', 'POST', { targetId: b.user.id, reason: 'spam' }, a.token)).s, 200);
  assert.equal((await call('/admin/reports', 'GET', null, admin.token)).s, 200);
  assert.equal((await call('/admin/action', 'POST', { userId: b.user.id, action: 'suspend' }, admin.token)).s, 200);
  assert.equal((await call('/me', 'GET', null, b.token)).s, 403); wa.close(); wb.close();
});
test('J7 chat stream with host: free until host replies, then joiner pays 10 per 4 msgs, host earns, replies free', async () => {
  const h = await mk(), j = await mk({ coins: 100 }); await call('/host', 'POST', { on: true, mode: 'audio' }, h.token);
  const wh = await open(h), wj = await open(j); const d0 = H.bal(h, 'diamonds');
  for (let i = 0; i < 3; i++) send(wj, { t: 'dm', to: h.user.id, text: 'm' + i }); await until(() => wj.msgs.filter(m => m.t === 'dm').length >= 3);
  assert.equal(bal(j), 120, 'free before host replies');
  send(wh, { t: 'dm', to: j.user.id, text: 'hello' }); await until(() => wj.msgs.filter(m => m.t === 'dm').length >= 4);
  assert.equal(bal(h), 20);
  for (let i = 0; i < 5; i++) send(wj, { t: 'dm', to: h.user.id, text: 'p' + i }); await until(() => wj.msgs.filter(m => m.t === 'dm').length >= 9);
  assert.equal(bal(j), 100, '2 blocks of 10 for 5 paid msgs'); assert.equal(H.bal(h, 'diamonds') - d0, 4); wh.close(); wj.close();
});
test('J8 making room full date is free, counts once; 5 dates unlock RJ apply; admin approves; RJ can host', async () => {
  const rj = await mk(); H.db.users[rj.user.id].rjStatus = 'approved';
  const g = await mk({ gender: 'female' }), b = await mk({ gender: 'male' });
  const coins0 = bal(g);
  for (let i = 0; i < 5; i++) {
    const r = (await call('/making/rooms', 'POST', { language: 'Hindi' }, rj.token)).j;
    await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, b.token); await call(`/making/${r.id}/join`, 'POST', { seat: 'girl' }, g.token);
    H.adv(300001); H.making.tick();
  }
  assert.equal(bal(g), coins0); const me = (await call('/making/me', 'GET', null, g.token)).j; assert.equal(me.datesCompleted, 5); assert.equal(me.canApply, true);
  const ap = await call('/making/rj/apply', 'POST', { sample: 'x'.repeat(40), intro: 'hi' }, g.token); assert.equal(ap.s, 200, JSON.stringify(ap.j));
  const list = (await call('/admin/rj-applications', 'GET', null, admin.token)).j; assert.equal(list.length, 1);
  assert.equal((await call('/admin/rj-applications/' + list[0].id, 'POST', { decision: 'approve' }, admin.token)).s, 200);
  assert.equal((await call('/making/me', 'GET', null, g.token)).j.isRj, true);
  assert.equal((await call('/making/rooms', 'POST', { language: 'Hindi' }, g.token)).s, 200);
});
