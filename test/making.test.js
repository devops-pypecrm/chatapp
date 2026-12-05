const test = require('node:test'); const assert = require('node:assert');
const http = require('http'); const WebSocket = require('ws');
process.env.RL_OTP_IP = '100000'; process.env.RL_VERIFY_IP = '100000';
let T = 1e12; global.__fakeNow = () => T;
const { app } = require('../src/app'); const { attach } = require('../src/ws'); const { db } = require('../src/store'); const making = require('../src/making');
let base, server, port;
test.before(async () => { server = http.createServer(app); attach(server); await new Promise(r => server.listen(0, r)); port = server.address().port; base = 'http://127.0.0.1:' + port; });
test.after(() => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(), 100); });
const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let n = 0;
const mk = async (gender) => { const phone = '+9197' + String(60000000 + ++n); await call('/auth/otp', 'POST', { phone }); const r = await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' }); if (gender) await call('/me', 'PATCH', { gender, languages: ['Malayalam'] }, r.j.token); return r.j; };
const until = async (f, ms = 2000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 10)); } throw new Error('timeout'); };
let admin, rj;
const makeRj = async () => { const u = await mk('male'); db.users[u.user.id].rjStatus = 'approved'; return u; };
const fullDate = async (rjU, boy, girl, endAs = 'complete') => {
  const r = (await call('/making/rooms', 'POST', { language: 'Malayalam', title: 'Date' }, rjU.token)).j;
  assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, boy.token)).s, 200);
  const j = await call(`/making/${r.id}/join`, 'POST', { seat: 'girl' }, girl.token); assert.equal(j.j.status, 'live'); assert.equal(j.j.endsAt - j.j.startedAt, 300000);
  if (endAs === 'complete') { T += 300000; making.tick(); } else if (endAs === 'early') { T += 120000; making.tick(); await call(`/making/${r.id}/leave`, 'POST', null, boy.token); }
  return r.id;
};
test('setup: first user is admin; gender validated', async () => {
  admin = await mk('female'); assert.equal(admin.user.role, 'admin');
  assert.equal((await call('/me', 'PATCH', { gender: 'x' }, admin.token)).s, 400);
});
test('only approved RJs can host; list shows open rooms plus demo cards outside production', async () => {
  const u = await mk('male'); assert.equal((await call('/making/rooms', 'POST', { language: 'Malayalam' }, u.token)).s, 403);
  rj = await makeRj(); const r = await call('/making/rooms', 'POST', { language: 'Malayalam', title: 'Hello' }, rj.token); assert.equal(r.s, 200); assert.equal(r.j.status, 'waiting');
  assert.equal((await call('/making/rooms', 'POST', { language: 'Malayalam' }, rj.token)).s, 409);
  const list = (await call('/making/rooms', 'GET', null, u.token)).j; assert.ok(list.some(x => x.id === r.j.id && !x.demo) && list.some(x => x.demo));
  assert.equal((await call('/making/demo_m0/join', 'POST', { seat: 'boy' }, u.token)).s, 404);
});
test('seat rules: gender per seat, gender required, one room per user, seat taken', async () => {
  const host = await makeRj(); const r = (await call('/making/rooms', 'POST', { language: 'Malayalam' }, host.token)).j;
  const noG = await mk(); assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, noG.token)).s, 403);
  const boy = await mk('male'), girl = await mk('female'), boy2 = await mk('male');
  assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'girl' }, boy.token)).s, 403);
  assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, girl.token)).s, 403);
  assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'rj' }, boy.token)).s, 400);
  assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, boy.token)).s, 200);
  assert.equal((await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, boy2.token)).s, 409);
  const r2 = (await call('/making/rooms', 'POST', { language: 'Malayalam' }, (await makeRj()).token)).j;
  assert.equal((await call(`/making/${r2.id}/join`, 'POST', { seat: 'boy' }, boy.token)).s, 409);
  await call(`/making/${r.id}/leave`, 'POST', null, boy.token); assert.equal((await call(`/making/${r.id}`, 'GET', null, boy.token)).j.seats.boy, null);
  await call(`/making/${r.id}/leave`, 'POST', null, host.token); assert.equal((await call(`/making/${r.id}`, 'GET', null, boy.token)).j.endReason, 'cancelled');
});
test('room goes live at 3 people, ws pushes live and ended, completed date counts once for boy and girl only', async () => {
  const host = await makeRj(), boy = await mk('male'), girl = await mk('female');
  const w = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${boy.token}`); w.msgs = []; w.on('message', d => w.msgs.push(JSON.parse(d))); await new Promise(r => w.on('open', r));
  const id = await fullDate(host, boy, girl);
  await until(() => w.msgs.some(m => m.t === 'making:live') && w.msgs.some(m => m.t === 'making:ended' && m.room.endReason === 'completed')); w.close();
  making.tick(); making.tick();
  const me = (await call('/making/me', 'GET', null, boy.token)).j; assert.equal(me.datesCompleted, 1); assert.equal(me.remaining, 4); assert.equal(me.canApply, false);
  assert.equal((await call('/making/me', 'GET', null, girl.token)).j.datesCompleted, 1);
  assert.equal(db.users[host.user.id].datesCompleted || 0, 0);
  assert.equal(db.dates.filter(d => d.roomId === id).length, 1);
  assert.equal((await call(`/making/${id}/join`, 'POST', { seat: 'boy' }, (await mk('male')).token)).s, 409);
  assert.equal((await call(`/making/${id}/rate`, 'POST', { stars: 4 }, boy.token)).s, 200); assert.equal((await call(`/making/${id}/rate`, 'POST', { stars: 4 }, boy.token)).s, 409);
  assert.equal((await call(`/making/${id}/rate`, 'POST', { stars: 4 }, host.token)).s, 403);
});
test('leaving early or timer not reached does not count as a date', async () => {
  const host = await makeRj(), boy = await mk('male'), girl = await mk('female');
  const id = await fullDate(host, boy, girl, 'early');
  const r = (await call(`/making/${id}`, 'GET', null, boy.token)).j; assert.equal(r.status, 'ended'); assert.equal(r.endReason, 'left');
  assert.equal((await call('/making/me', 'GET', null, boy.token)).j.datesCompleted, 0);
  const h2 = await makeRj(), b2 = await mk('male'), g2 = await mk('female'); await fullDate(h2, b2, g2, 'none'); T += 299000; making.tick();
  assert.equal((await call('/making/me', 'GET', null, b2.token)).j.datesCompleted, 0); T += 2000; making.tick();
  assert.equal((await call('/making/me', 'GET', null, b2.token)).j.datesCompleted, 1);
});
test('RJ application: blocked below 5 dates, needs audio, one pending, admin approve unlocks hosting; reject allows reapply', async () => {
  const boy = await mk('male'); const g = await mk('female');
  for (let i = 0; i < 4; i++) await fullDate(await makeRj(), boy, g);
  const early = await call('/making/rj/apply', 'POST', { sample: 'aud' }, boy.token); assert.equal(early.s, 403); assert.equal(early.j.remaining, 1);
  await fullDate(await makeRj(), boy, g);
  assert.equal((await call('/making/me', 'GET', null, boy.token)).j.canApply, true);
  assert.equal((await call('/making/rj/apply', 'POST', {}, boy.token)).s, 400);
  const ap = await call('/making/rj/apply', 'POST', { sample: 'data:audio/m4a;base64,AAAA' }, boy.token); assert.equal(ap.s, 200); assert.equal(ap.j.status, 'pending');
  assert.equal((await call('/making/rj/apply', 'POST', { sample: 'x' }, boy.token)).s, 409);
  assert.equal((await call('/making/me', 'GET', null, boy.token)).j.rjStatus, 'pending');
  assert.equal((await call('/admin/rj-applications', 'GET', null, boy.token)).s, 403);
  const q = (await call('/admin/rj-applications', 'GET', null, admin.token)).j; const mine = q.find(x => x.id === ap.j.id); assert.equal(mine.datesCompleted, 5);
  assert.equal((await call(`/admin/rj-applications/${ap.j.id}`, 'POST', { decision: 'reject' }, admin.token)).s, 200);
  assert.equal((await call('/making/rooms', 'POST', { language: 'Malayalam' }, boy.token)).s, 403);
  const ap2 = await call('/making/rj/apply', 'POST', { sample: 'again' }, boy.token); assert.equal(ap2.s, 200);
  await call(`/admin/rj-applications/${ap2.j.id}`, 'POST', { decision: 'approve' }, admin.token);
  assert.equal((await call('/making/me', 'GET', null, boy.token)).j.isRj, true);
  assert.equal((await call('/making/rooms', 'POST', { language: 'Malayalam' }, boy.token)).s, 200);
  assert.equal((await call('/making/rj/apply', 'POST', { sample: 'x' }, boy.token)).s, 409);
});
test('rtc token for a making room: only seated users, all three can publish', async () => {
  const host = await makeRj(), boy = await mk('male'), girl = await mk('female'), other = await mk('male');
  const r = (await call('/making/rooms', 'POST', { language: 'Malayalam' }, host.token)).j;
  Object.assign(process.env, { LIVEKIT_URL: 'wss://x.livekit.cloud', LIVEKIT_API_KEY: 'devkey', LIVEKIT_API_SECRET: 'secretsecretsecretsecretsecret123456' });
  try {
    await call(`/making/${r.id}/join`, 'POST', { seat: 'boy' }, boy.token);
    const t = (await call('/rtc/token', 'POST', { roomId: r.id }, boy.token)).j; assert.equal(JSON.parse(Buffer.from(t.token.split('.')[1], 'base64url')).video.canPublish, true);
    assert.equal((await call('/rtc/token', 'POST', { roomId: r.id }, other.token)).s, 403);
  } finally { delete process.env.LIVEKIT_URL; delete process.env.LIVEKIT_API_KEY; delete process.env.LIVEKIT_API_SECRET; }
});
