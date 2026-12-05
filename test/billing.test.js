const test = require('node:test'); const assert = require('node:assert');
const http = require('http'); const WebSocket = require('ws');
process.env.RL_OTP_IP = '100000'; process.env.RL_VERIFY_IP = '100000';
let T = 2e12; global.__fakeNow = () => T;
const { app } = require('../src/app'); const wsm = require('../src/ws'); const { db } = require('../src/store'); const ledger = require('../src/ledger'); const making = require('../src/making');
let base, server, port;
test.before(async () => { server = http.createServer(app); wsm.attach(server); await new Promise(r => server.listen(0, r)); port = server.address().port; base = 'http://127.0.0.1:' + port; });
test.after(() => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(), 100); });
const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let n = 0;
const mk = async (gender, coins = 0) => { const phone = '+9196' + String(50000000 + ++n); await call('/auth/otp', 'POST', { phone }); const r = await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' }); await call('/me', 'PATCH', { languages: ['Hindi'], ...(gender ? { gender } : {}) }, r.j.token); if (coins) await fund(r.j, coins); return r.j; };
const fund = async (u, coins) => { ledger.add(u.user.id, 'coins', coins, 'purchase-mock'); };
const bal = (u) => ledger.balance(u.user.id, 'coins');
const open = (u) => new Promise((res, rej) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${u.token}`); w.msgs = []; w.on('message', d => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); });
const until = async (f, ms = 2000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 10)); } throw new Error('timeout'); };
const send = (w, o) => w.send(JSON.stringify(o));
const startCall = async (a, b, mode = 'audio') => { const wa = await open(a), wb = await open(b); send(wa, { t: 'match', language: 'Hindi', mode }); await until(() => wa.msgs.some(m => m.t === 'queued')); send(wb, { t: 'match', language: 'Hindi', mode }); const m = await until(() => wa.msgs.find(x => x.t === 'matched')); return { wa, wb, callId: m.call.id }; };

test('the joiner needs coins to join a waiting host (20 signup coins < 30/min audio); waiting costs nothing', async () => {
  const host = await mk(), poor = await mk(); const wh = await open(host), wp = await open(poor);
  send(wh, { t: 'match', language: 'Hindi', mode: 'audio' }); await until(() => wh.msgs.some(m => m.t === 'queued'));
  send(wp, { t: 'match', language: 'Hindi', mode: 'audio' }); const e = await until(() => wp.msgs.find(m => m.t === 'error'));
  assert.equal(e.error, 'insufficient coins'); assert.equal(e.need, 30); assert.equal(bal(poor), 20); assert.equal(bal(host), 20); wh.close(); wp.close();
  const b = await mk('', 40); await call('/me/verify-voice', 'POST', { sample: 's' }, b.token); const w2 = await open(b); const h2 = await mk(); await call('/me/verify-voice', 'POST', { sample: 's' }, h2.token); const wh2 = await open(h2);
  send(wh2, { t: 'match', language: 'Hindi', mode: 'video' }); await until(() => wh2.msgs.some(m => m.t === 'queued'));
  send(w2, { t: 'match', language: 'Hindi', mode: 'video' }); assert.equal((await until(() => w2.msgs.find(m => m.t === 'error'))).need, 90); w2.close(); wh2.close();
});
const dia = (u) => ledger.balance(u.user.id, 'diamonds');
test('random call: the joiner (arriving user) pays per minute, the waiting host pays nothing and earns 20%; ends when the joiner runs out', async () => {
  const host = await mk('', 60), joiner = await mk('', 30); // 80 and 50 coins
  const { wa, wb, callId } = await startCall(host, joiner);
  assert.equal(bal(joiner), 20); assert.equal(bal(host), 80); assert.equal(dia(host), 6); // 20% of 30
  T += 59000; wsm.billingTick(); assert.equal(bal(joiner), 20);
  T += 2000; wsm.billingTick(); // joiner has 20 < 30: call ends, no second charge
  await until(() => wa.msgs.some(m => m.t === 'ended' && m.reason === 'coins') && wb.msgs.some(m => m.t === 'ended' && m.reason === 'coins'));
  assert.equal(bal(joiner), 20); assert.equal(bal(host), 80); assert.equal(dia(host), 6); assert.equal(db.rooms[callId].live, false);
  T += 120000; wsm.billingTick(); assert.equal(bal(joiner), 20); wa.close(); wb.close();
});
test('billing continues each minute, host share never exceeds the charge, hangup stops it, outsiders cannot end the call', async () => {
  const host = await mk('', 0), joiner = await mk('', 300), c = await mk('', 0); // joiner 320
  const { wa, wb, callId } = await startCall(host, joiner);
  T += 61000; wsm.billingTick(); T += 60000; wsm.billingTick();
  assert.equal(bal(joiner), 320 - 90); assert.equal(bal(host), 20); assert.equal(dia(host), 18);
  const wc = await open(c); send(wc, { t: 'end', callId, to: joiner.user.id }); await new Promise(r => setTimeout(r, 80)); assert.equal(db.rooms[callId].live, true);
  send(wb, { t: 'end', callId, to: host.user.id }); await until(() => wa.msgs.some(m => m.t === 'ended' && m.reason === 'hangup'));
  T += 300000; wsm.billingTick(); assert.equal(bal(joiner), 320 - 90);
  const charged = db.ledger.filter(e => e.ref === callId && e.reason === 'call-minute').reduce((s, e) => s - e.amount, 0), earned = db.ledger.filter(e => e.ref === callId && e.reason === 'host-earning').reduce((s, e) => s + e.amount, 0);
  assert.equal(charged, 90); assert.ok(earned <= charged * 0.2 + 1e-9); assert.equal(db.ledger.filter(e => e.ref === callId && e.userId === host.user.id && e.currency === 'coins').length, 0);
  wa.close(); wb.close(); wc.close();
});
test('video costs 90 per minute to the joiner and a dropped connection ends and stops billing', async () => {
  const host = await mk('', 0), joiner = await mk('', 100); for (const u of [host, joiner]) await call('/me/verify-voice', 'POST', { sample: 's' }, u.token);
  await fund(host, 100); const { wa, wb } = await startCall(host, joiner, 'video'); assert.equal(bal(joiner), 120 - 90); assert.equal(dia(host), 18);
  wa.close(); await until(() => wb.msgs.some(m => m.t === 'ended' && m.reason === 'disconnect'));
  T += 200000; wsm.billingTick(); assert.equal(bal(joiner), 30); wb.close();
});
test('host mode: toggle, single audio/video room, listing, join-host charges only the joiner, one joiner at a time, offline/blocked/self rejected', async () => {
  const host = await mk('', 0), j1 = await mk('', 100), j2 = await mk('', 100), j3 = await mk('', 100);
  assert.equal((await call('/host', 'POST', { on: true, mode: 'video' }, host.token)).s, 403); // not voice verified
  assert.equal((await call('/host', 'POST', { on: true, mode: 'bogus' }, host.token)).s, 400);
  assert.equal((await call('/host', 'POST', { on: true, mode: 'audio' }, host.token)).s, 200);
  const wh = await open(host), w1 = await open(j1), w2 = await open(j2);
  let list = (await call('/online', 'GET', null, j1.token)).j.filter(x => !x.demo); assert.deepEqual(list.map(x => [x.id, x.mode]), [[host.user.id, 'audio']]);
  assert.equal((await call('/online', 'GET', null, host.token)).j.filter(x => !x.demo).length, 0); // not in own list
  send(wh, { t: 'join-host', host: host.user.id }); assert.equal((await until(() => wh.msgs.find(m => m.t === 'error'))).error, 'host not available');
  send(w1, { t: 'join-host', host: host.user.id }); await until(() => w1.msgs.some(m => m.t === 'matched'));
  assert.equal(bal(j1), 120 - 30); assert.equal(bal(host), 20); assert.equal(dia(host), 6); assert.equal(w1.msgs.find(m => m.t === 'matched').role, 'joiner'); assert.equal(wh.msgs.find(m => m.t === 'matched').role, 'host');
  send(w2, { t: 'join-host', host: host.user.id }); assert.equal((await until(() => w2.msgs.find(m => m.t === 'error'))).error, 'host is busy'); assert.equal(bal(j2), 120);
  const e = (await call('/host/earnings', 'GET', null, host.token)).j; assert.equal(e.diamonds, 6); assert.equal(e.sharePct, 20); assert.equal(e.recent.length, 1);
  const w3 = await open(j3); await call('/host', 'POST', { on: false }, host.token); send(w3, { t: 'join-host', host: host.user.id }); await until(() => w3.msgs.some(m => m.error === 'host not available'));
  await call('/host', 'POST', { on: true, mode: 'audio' }, host.token); await call(`/blocks/${host.user.id}`, 'POST', null, j3.token); T += 1;
  wh.close(); w1.close(); w2.close(); w3.close();
});
test('host share is configurable and can never exceed what was charged', async () => {
  for (const pct of ['0', '20', '55', '100', '250']) {
    process.env.HOST_SHARE_PCT = pct;
    try { const host = await mk('', 0), joiner = await mk('', 100); const { wa, wb, callId } = await startCall(host, joiner); wa.close(); wb.close();
      const charged = 30, earned = db.ledger.filter(e => e.ref === callId && e.reason === 'host-earning').reduce((s, e) => s + e.amount, 0);
      assert.ok(earned <= charged, `pct ${pct}`); assert.equal(earned, Math.floor(30 * Math.min(100, Number(pct)) / 100)); }
    finally { delete process.env.HOST_SHARE_PCT; }
  }
});
test('host chat: free until the host replies, then the joiner pays per block (host earns 20%); no double charge; host replies are free', async () => {
  const host = await mk('', 0), j = await mk('', 100); await call('/host', 'POST', { on: true, mode: 'audio' }, host.token); // joiner has 120
  const wh = await open(host), wj = await open(j); const dm = (w, to, text) => send(w, { t: 'dm', to, text }); const got = (w, k) => until(() => w.msgs.filter(m => m.t === 'dm').length >= k);
  dm(wj, host.user.id, 'hi'); dm(wj, host.user.id, 'anyone there?'); await got(wj, 2); assert.equal(bal(j), 120); assert.equal(dia(host), 0); // free before reply
  dm(wh, j.user.id, 'hello!'); await got(wj, 3); assert.equal(bal(j), 120); assert.equal(bal(host), 20); // host reply is free for both
  for (let i = 0; i < 4; i++) dm(wj, host.user.id, 'j' + i); await got(wj, 7); assert.equal(bal(j), 110); assert.equal(dia(host), 2); // block of 4 = 10 coins, host 20%
  dm(wh, j.user.id, 'again'); await got(wj, 8); assert.equal(bal(j), 110);
  dm(wj, host.user.id, 'next'); await got(wj, 9); assert.equal(bal(j), 100); assert.equal(dia(host), 4);
  const charged = db.ledger.filter(e => e.reason === 'chat-block' && e.userId === j.user.id).length; assert.equal(charged, 2);
  assert.equal(db.ledger.filter(e => e.userId === host.user.id && e.currency === 'coins' && e.amount < 0).length, 0); // host never pays
  assert.equal(db.hostChats[j.user.id + '>' + host.user.id].hostReplied, true);
  wh.close(); wj.close();
});
test('chat is free until friends, then 10 coins per block of 4 messages sent; broke senders are refused', async () => {
  const a = await mk('', 0), b = await mk('', 0); await fund(a, 15); // a has 35
  const wa = await open(a), wb = await open(b); const dm = (w, to, text) => send(w, { t: 'dm', to, text });
  const got = (w, k) => until(() => w.msgs.filter(m => m.t === 'dm').length >= k);
  dm(wa, b.user.id, 'm1'); dm(wb, a.user.id, 'm2'); dm(wa, b.user.id, 'm3'); dm(wb, a.user.id, 'm4'); await got(wa, 4);
  assert.equal(bal(a), 35); assert.equal(bal(b), 20); // free until friends
  for (let i = 5; i <= 8; i++) dm(wa, b.user.id, 'a' + i); await got(wa, 8); assert.equal(bal(a), 25); // one block of 4 = 10
  dm(wa, b.user.id, 'a9'); await got(wa, 9); assert.equal(bal(a), 15);
  for (let i = 10; i <= 12; i++) dm(wa, b.user.id, 'a' + i); await got(wa, 12); assert.equal(bal(a), 15);
  dm(wa, b.user.id, 'a13'); await got(wa, 13); assert.equal(bal(a), 5);
  dm(wa, b.user.id, 'a14'); dm(wa, b.user.id, 'a15'); dm(wa, b.user.id, 'a16'); await got(wa, 16); // still inside the paid block
  dm(wa, b.user.id, 'a17'); const e = await until(() => wa.msgs.find(m => m.t === 'error' && m.error === 'insufficient coins')); assert.equal(e.need, 10);
  assert.equal(db.messages.filter(m => m.from === a.user.id).length, 2 + 12); assert.equal(bal(a), 5);
  dm(wb, a.user.id, 'b-reply'); await got(wb, 17); assert.equal(bal(b), 10); // the replier pays for their own block
  wa.close(); wb.close();
});
test('Making Rooms are free: a full date and an RJ application move no coins', async () => {
  const rj = await mk('male'); db.users[rj.user.id].rjStatus = 'approved'; const boy = await mk('male'), girl = await mk('female');
  const before = [rj, boy, girl].map(bal); const entries = db.ledger.length;
  const r = (await call('/making/rooms', 'POST', { language: 'Hindi' }, rj.token)).j;
  await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, boy.token); await call(`/making/${r.id}/join`, 'POST', { seat: 'girl' }, girl.token);
  T += 300001; making.tick(); await call(`/making/${r.id}/rate`, 'POST', { stars: 5 }, boy.token);
  assert.equal((await call('/making/me', 'GET', null, boy.token)).j.datesCompleted, 1);
  assert.deepEqual([rj, boy, girl].map(bal), before); assert.equal(db.ledger.length, entries);
  const cfg = (await call('/config')).j; assert.equal(cfg.prices.audio, 30); assert.equal(cfg.prices.video, 90);
});
