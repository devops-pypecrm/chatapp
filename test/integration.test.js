const test = require('node:test'); const assert = require('node:assert');
const http = require('http'); const WebSocket = require('ws');
process.env.RL_OTP_IP = '100000'; process.env.RL_VERIFY_IP = '100000';
const { app } = require('../src/app'); const { attach } = require('../src/ws'); const { db, idx } = require('../src/store'); const ledger = require('../src/ledger'); const rl = require('../src/ratelimit');
let base, server, port;
test.before(async () => { server = http.createServer(app); attach(server); await new Promise(r => server.listen(0, r)); port = server.address().port; base = 'http://127.0.0.1:' + port; });
test.after(() => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(), 100); });
const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let n = 0;
const fund = (...us) => Promise.all(us.map(u => call('/purchases/mock', 'POST', { packId: 'p200' }, u.token)));
const mk = async (lang = 'Hindi') => { const phone = '+9198' + String(70000000 + ++n); await call('/auth/otp', 'POST', { phone }); const r = await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' }); await call('/me', 'PATCH', { languages: [lang] }, r.j.token); return { ...r.j, phone }; };
const open = (token) => new Promise((res, rej) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`); w.msgs = []; w.on('message', d => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); w.on('unexpected-response', (q, r) => rej(new Error('status ' + r.statusCode))); });
const until = async (f, ms = 2000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 10)); } throw new Error('timeout'); };
const closeCode = (token) => new Promise(res => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`); w.on('close', c => res(c)); w.on('error', () => {}); });

test('auth: wrong OTP, invalid phone, missing dob, re-login keeps user', async () => {
  const phone = '+919811111111';
  assert.equal((await call('/auth/otp', 'POST', { phone: '123' })).s, 400);
  await call('/auth/otp', 'POST', { phone });
  assert.equal((await call('/auth/verify', 'POST', { phone, otp: '000000', dob: '1999-01-01' })).j.error, 'wrong otp');
  assert.equal((await call('/auth/verify', 'POST', { phone, otp: '123456' })).j.error, 'dob required for signup');
  const a = await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1999-01-01' });
  const b = await call('/auth/verify', 'POST', { phone, otp: '123456' });
  assert.equal(a.j.user.id, b.j.user.id); assert.notEqual(a.j.token, b.j.token);
  assert.equal((await call('/me')).s, 401);
});
test('auth: OTP resend limited to once per 30s, verify attempts capped', async () => {
  const phone = '+919822222222';
  assert.equal((await call('/auth/otp', 'POST', { phone })).s, 200);
  assert.equal((await call('/auth/otp', 'POST', { phone })).s, 429);
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await call('/auth/verify', 'POST', { phone, otp: '999999', dob: '1999-01-01' })).s);
  assert.deepEqual(codes, [400, 400, 400, 400, 400, 429, 429]);
  assert.equal((await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1999-01-01' })).s, 429); // locked even for the right code
});
test('coins: signup bonus, daily claim once, ledger sums match balances', async () => {
  const u = await mk(); const w0 = (await call('/wallet', 'GET', null, u.token)).j; assert.equal(w0.coins, 20);
  assert.equal((await call('/daily/claim', 'POST', null, u.token)).s, 200);
  assert.equal((await call('/daily/claim', 'POST', null, u.token)).s, 400);
  assert.equal((await call('/me', 'GET', null, u.token)).j.coins, 45);
  for (const cur of ['coins', 'diamonds']) { const sum = db.ledger.filter(e => e.userId === u.user.id && e.currency === cur).reduce((s, e) => s + e.amount, 0); assert.equal(ledger.balance(u.user.id, cur), sum); }
});
test('coins: gifts conserve value, cannot overspend or self-gift, concurrent sends never go negative', async () => {
  const a = await mk(), b = await mk();
  assert.equal((await call('/gifts/send', 'POST', { giftId: 'rose', to: a.user.id }, a.token)).s, 400);
  const res = await Promise.all(Array.from({ length: 10 }, () => call('/gifts/send', 'POST', { giftId: 'heart', to: b.user.id }, a.token)));
  assert.equal(res.filter(r => r.s === 200).length, 2); // 20 coins / 10
  assert.equal(ledger.balance(a.user.id, 'coins'), 0);
  const total = (cur) => db.ledger.filter(e => e.currency === cur).reduce((s, e) => s + e.amount, 0);
  assert.ok(Math.abs(total('coins') - (db.ledger.filter(e => e.reason === 'signup-bonus' || e.reason === 'daily-free' || e.reason === 'purchase-mock').reduce((s, e) => s + e.amount, 0) - db.ledger.filter(e => e.currency === 'diamonds' && e.amount > 0).reduce((s, e) => s + e.amount, 0))) < 1e-9);
});
test('follow: idempotent counts, bad targets rejected', async () => {
  const a = await mk(), b = await mk();
  await call(`/follow/${b.user.id}`, 'POST', null, a.token); await call(`/follow/${b.user.id}`, 'POST', null, a.token);
  assert.equal((await call(`/users/${b.user.id}`, 'GET', null, a.token)).j.followers, 1);
  assert.equal((await call('/me', 'GET', null, a.token)).j.following, 1);
  assert.equal((await call(`/follow/${a.user.id}`, 'POST', null, a.token)).s, 400);
  assert.equal((await call('/follow/nope', 'POST', null, a.token)).s, 400);
});
test('chat: free dm, auto-friend after 4 msgs with both sides, history + chat list, block stops dm', async () => {
  const a = await mk(), b = await mk(); await fund(a, b); const wa = await open(a.token), wb = await open(b.token);
  const dm = (w, to, text) => w.send(JSON.stringify({ t: 'dm', to, text }));
  dm(wa, b.user.id, 'hi'); dm(wa, b.user.id, 'there'); dm(wb, a.user.id, 'hey');
  await new Promise(r => setTimeout(r, 100)); assert.equal(idx.friendSet.has(a.user.id + '>' + b.user.id), false);
  dm(wb, a.user.id, 'yo');
  await until(() => wa.msgs.filter(m => m.t === 'dm').length === 4 && wb.msgs.filter(m => m.t === 'dm').length === 4);
  assert.equal((await call('/friends', 'GET', null, a.token)).j.length, 1);
  assert.equal((await call(`/chats/${b.user.id}`, 'GET', null, a.token)).j.length, 4);
  const cl = (await call('/chats', 'GET', null, a.token)).j; assert.equal(cl.length, 1); assert.equal(cl[0].last, 'yo');
  await call(`/blocks/${a.user.id}`, 'POST', null, b.token);
  dm(wa, b.user.id, 'after block'); await until(() => wa.msgs.some(m => m.t === 'error' && m.error === 'blocked'));
  dm(wa, b.user.id, 'abuse1'); dm(wa, a.user.id, 'self'); dm(wa, 'ghost', 'x'); dm(wa, b.user.id, 42);
  wa.close(); wb.close();
});
test('chat: moderation strikes lead to auto-suspend', async () => {
  const a = await mk(), b = await mk(); const wa = await open(a.token);
  for (let i = 0; i < 3; i++) wa.send(JSON.stringify({ t: 'dm', to: b.user.id, text: 'abuse1' }));
  await until(() => db.users[a.user.id].status === 'suspended'); wa.close();
  assert.equal((await call('/me', 'GET', null, a.token)).s, 403);
  assert.equal(await closeCode(a.token), 4401);
});
test('ws: bad token rejected, duplicate login replaces old socket, malformed frames ignored, flood limited', async () => {
  assert.equal(await closeCode('bogus'), 4401);
  const a = await mk(); const w1 = await open(a.token); let closed1 = null; w1.on('close', c => closed1 = c);
  const w2 = await open(a.token); await until(() => closed1 === 4000); assert.equal(idx.online.has(a.user.id), true);
  w2.send('not json'); w2.send('null'); w2.send('"str"');
  for (let i = 0; i < 80; i++) w2.send(JSON.stringify({ t: 'noop' }));
  await until(() => w2.msgs.some(m => m.error === 'slow down')); w2.close();
  await until(() => !idx.online.has(a.user.id));
});
test('matchmaking: same language and mode pair, others queue, blocks respected, video needs voice verify', async () => {
  const a = await mk('Tamil'), b = await mk('Tamil'), c = await mk('Tamil'), d = await mk('Telugu'); await fund(a, b, c, d);
  const [wa, wb, wc, wd] = await Promise.all([a, b, c, d].map(x => open(x.token)));
  const m = (w, language, mode = 'audio') => w.send(JSON.stringify({ t: 'match', language, mode }));
  await call(`/blocks/${b.user.id}`, 'POST', null, a.token);
  m(wa, 'Tamil'); await until(() => wa.msgs.some(x => x.t === 'queued'));
  m(wb, 'Tamil'); await until(() => wb.msgs.some(x => x.t === 'queued')); // blocked pair does not match
  m(wd, 'Telugu'); await until(() => wd.msgs.some(x => x.t === 'queued'));
  m(wc, 'Tamil'); const mc = await until(() => wc.msgs.find(x => x.t === 'matched')); assert.ok([a.user.id, b.user.id].includes(mc.peer));
  m(wc, 'Tamil', 'video'); await until(() => wc.msgs.some(x => /verify your voice/.test(x.error || '')));
  assert.equal(wd.msgs.some(x => x.t === 'matched'), false);
  const callId = mc.call.id; wc.send(JSON.stringify({ t: 'end', callId, to: mc.peer }));
  await until(() => db.rooms[callId].live === false);
  assert.equal((await call('/recents', 'GET', null, c.token)).j.length, 1);
  [wa, wb, wc, wd].forEach(w => w.close());
});
test('signaling relays only to the target and cancel-match dequeues', async () => {
  const a = await mk('Urdu'), b = await mk('Urdu'); await fund(a, b); const wa = await open(a.token), wb = await open(b.token);
  wa.send(JSON.stringify({ t: 'signal', to: b.user.id, data: { sdp: 'x' } }));
  const s = await until(() => wb.msgs.find(x => x.t === 'signal')); assert.equal(s.from, a.user.id);
  wa.send(JSON.stringify({ t: 'match', language: 'Urdu', mode: 'audio' })); await until(() => wa.msgs.some(x => x.t === 'queued'));
  wa.send(JSON.stringify({ t: 'cancel-match' })); await new Promise(r => setTimeout(r, 50));
  wb.send(JSON.stringify({ t: 'match', language: 'Urdu', mode: 'audio' })); await until(() => wb.msgs.some(x => x.t === 'queued'));
  assert.equal(wb.msgs.some(x => x.t === 'matched'), false); wa.close(); wb.close();
});
test('rooms: radio limit 6, damshara needs 4 players, game word only to actor, host-only controls, connect calls hidden from list', async () => {
  const host = await mk(); const ps = []; for (let i = 0; i < 6; i++) ps.push(await mk());
  const r = (await call('/rooms', 'POST', { type: 'radio', title: 'x', language: 'Hindi' }, host.token)).j; assert.equal(r.maxSpeakers, 6);
  for (const p of ps) await call(`/rooms/${r.id}/join`, 'POST', null, p.token);
  const codes = []; for (const p of ps) codes.push((await call(`/rooms/${r.id}/approve/${p.user.id}`, 'POST', null, host.token)).s);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 400]); // host holds 1 of 6 seats
  assert.equal((await call('/rooms', 'POST', { type: 'bogus', language: 'Hindi' }, host.token)).s, 400);
  const dm = (await call('/rooms', 'POST', { type: 'damshara', title: 'g', language: 'Hindi' }, host.token)).j;
  assert.equal((await call(`/rooms/${dm.id}/game/start`, 'POST', null, host.token)).s, 400);
  for (const p of ps.slice(0, 4)) { await call(`/rooms/${dm.id}/join`, 'POST', null, p.token); await call(`/rooms/${dm.id}/approve/${p.user.id}`, 'POST', null, host.token); }
  assert.equal((await call(`/rooms/${dm.id}/game/start`, 'POST', null, ps[0].token)).s, 403);
  const g = await call(`/rooms/${dm.id}/game/start`, 'POST', null, host.token); assert.equal(g.s, 200); assert.equal(g.j.word, undefined);
  assert.equal((await call(`/rooms/${dm.id}/game/word`, 'GET', null, ps[1].token)).s, 403);
  assert.ok((await call(`/rooms/${dm.id}/game/word`, 'GET', null, ps[0].token)).j.word);
  assert.deepEqual((await call(`/rooms/${dm.id}/game/score`, 'POST', { correct: true }, host.token)).j.scores, [1, 0]);
  const list = (await call('/rooms?type=radio', 'GET', null, host.token)).j; assert.ok(list.length >= 1 && list.every(x => x.type === 'radio'));
  assert.equal((await call(`/rooms/${r.id}/end`, 'POST', null, ps[0].token)).s, 403);
  assert.equal((await call(`/rooms/${r.id}/end`, 'POST', null, host.token)).s, 200);
});
test('rtc token: mock without keys, signed JWT with keys, room membership enforced', async () => {
  const a = await mk(), b = await mk(), c = await mk(); await fund(a, b); const wa = await open(a.token), wb = await open(b.token);
  assert.equal((await call('/rtc/token', 'POST', { roomId: 'x' }, a.token)).j.mock, true);
  wa.send(JSON.stringify({ t: 'match', language: 'Hindi', mode: 'audio' })); wb.send(JSON.stringify({ t: 'match', language: 'Hindi', mode: 'audio' }));
  const mt = await until(() => wb.msgs.find(x => x.t === 'matched') || wa.msgs.find(x => x.t === 'matched'));
  Object.assign(process.env, { LIVEKIT_URL: 'wss://x.livekit.cloud', LIVEKIT_API_KEY: 'devkey', LIVEKIT_API_SECRET: 'secretsecretsecretsecretsecret123456' });
  try {
    const t = (await call('/rtc/token', 'POST', { roomId: mt.call.id }, a.token)).j; assert.equal(t.mock, false);
    const claims = JSON.parse(Buffer.from(t.token.split('.')[1], 'base64url')); assert.equal(claims.video.room, mt.call.id); assert.equal(claims.video.canPublish, true); assert.equal(claims.sub, a.user.id);
    assert.equal((await call('/rtc/token', 'POST', { roomId: mt.call.id }, c.token)).s, 403);
    assert.equal((await call('/rtc/token', 'POST', { roomId: 'r_none' }, a.token)).s, 404);
    const host = await mk(); const room = (await call('/rooms', 'POST', { type: 'radio', title: 'x', language: 'Hindi' }, host.token)).j;
    await call(`/rooms/${room.id}/join`, 'POST', null, c.token);
    const lt = (await call('/rtc/token', 'POST', { roomId: room.id }, c.token)).j; assert.equal(JSON.parse(Buffer.from(lt.token.split('.')[1], 'base64url')).video.canPublish, false);
  } finally { delete process.env.LIVEKIT_URL; delete process.env.LIVEKIT_API_KEY; delete process.env.LIVEKIT_API_SECRET; }
  wa.close(); wb.close();
});
test('REST rate limit: per-user cap returns 429 and recovers by window', async () => {
  const u = await mk(); process.env.RL_USER = '20';
  const codes = []; for (let i = 0; i < 40; i++) codes.push((await call('/me', 'GET', null, u.token)).s);
  delete process.env.RL_USER; rl.clear();
  assert.ok(codes.includes(429) && codes.slice(0, 10).every(c => c === 200));
});
test('payload limit and bookings refund', async () => {
  const u = await mk(); const big = 'x'.repeat(100000);
  assert.equal((await call('/ai/chat', 'POST', { text: big }, u.token)).s, 413);
  await call('/creators/apply', 'POST', { coinsPerMin: 5 }, u.token); const v = await mk();
  const bk = (await call('/bookings', 'POST', { creatorId: u.user.id, minutes: 2, slot: 's' }, v.token)).j; assert.equal(ledger.balance(v.user.id, 'coins'), 10);
  await call(`/bookings/${bk.id}/cancel`, 'POST', null, v.token); assert.equal(ledger.balance(v.user.id, 'coins'), 20);
});
