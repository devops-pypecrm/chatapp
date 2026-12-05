const test = require('node:test'); const assert = require('node:assert');
const http = require('http'); const os = require('os'); const fs = require('fs'); const path = require('path');
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'up-')); process.env.RL_OTP_IP = '100000'; process.env.RL_VERIFY_IP = '100000'; process.env.MAX_UPLOAD_BYTES = String(200 * 1024);
const { app } = require('../src/app'); const { db } = require('../src/store');
let base, server;
test.before(async () => { server = http.createServer(app); await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.closeAllConnections?.(); server.close(); fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); setTimeout(() => process.exit(), 100); });
const call = async (p, m = 'GET', b, t, raw) => { const r = await fetch(base + '/api' + p, { method: m, headers: { ...(raw ? { 'content-type': raw } : { 'content-type': 'application/json' }), ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: raw ? b : b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let n = 0; const mk = async () => { const phone = '+9195' + String(40000000 + ++n); await call('/auth/otp', 'POST', { phone }); return (await call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' })).j; };
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 2)]);
test('photo upload: stored, served with nosniff, replaces and deletes old file', async () => {
  const u = await mk(); const r = await call('/me/photo', 'POST', png, u.token, 'image/png'); assert.equal(r.s, 200);
  assert.match(r.j.photo, /^\/uploads\/avatars\/.+\.png$/); assert.equal(r.j.avatar, r.j.photo); assert.equal(r.j.emoji, '🙂');
  const f = await fetch(base + r.j.photo); assert.equal(f.status, 200); assert.equal(f.headers.get('x-content-type-options'), 'nosniff'); assert.equal((await f.arrayBuffer()).byteLength, png.length);
  const r2 = await call('/me/photo', 'POST', jpg, u.token, 'application/octet-stream'); assert.match(r2.j.photo, /\.jpg$/);
  assert.equal((await fetch(base + r.j.photo)).status, 404);
  const d = await call('/me/photo', 'DELETE', null, u.token); assert.equal(d.j.photo, null); assert.equal(d.j.avatar, '🙂');
  assert.equal((await fetch(base + r2.j.photo)).status, 404);
});
test('photo upload rejects non-images, spoofed types, oversize, empty and anonymous', async () => {
  const u = await mk();
  assert.equal((await call('/me/photo', 'POST', Buffer.from('<svg onload=alert(1)>'.padEnd(100)), u.token, 'image/png')).s, 415);
  assert.equal((await call('/me/photo', 'POST', Buffer.from('<?php echo 1; ?>'.padEnd(100)), u.token, 'image/jpeg')).s, 415);
  assert.equal((await call('/me/photo', 'POST', Buffer.concat([jpg, Buffer.alloc(300 * 1024)]), u.token, 'image/jpeg')).s, 413);
  assert.equal((await call('/me/photo', 'POST', Buffer.alloc(0), u.token, 'image/png')).s, 400);
  assert.equal((await call('/me/photo', 'POST', png, null, 'image/png')).s, 401);
  assert.equal(db.users[u.user.id].photo || null, null);
  for (const evil of ['/uploads/%2e%2e/package.json', '/uploads/..%2fpackage.json']) assert.notEqual((await fetch(base + evil)).status, 200);
});
test('nickname: first set is free, then exactly one change; validation; bio length', async () => {
  const u = await mk();
  assert.equal((await call('/me', 'PATCH', { name: 'A' }, u.token)).s, 400);
  assert.equal((await call('/me', 'PATCH', { name: 'Aadhi' }, u.token)).s, 200);
  assert.equal((await call('/me')).s, 401);
  assert.equal((await call('/me', 'GET', null, u.token)).j.nameChangesLeft, 1);
  assert.equal((await call('/me', 'PATCH', { name: 'Aadhi' }, u.token)).s, 200); // same name is not a change
  assert.equal((await call('/me', 'PATCH', { name: 'Aadhi2' }, u.token)).s, 200);
  const third = await call('/me', 'PATCH', { name: 'Aadhi3' }, u.token); assert.equal(third.s, 403);
  assert.equal((await call('/me', 'GET', null, u.token)).j.name, 'Aadhi2'); assert.equal((await call('/me', 'GET', null, u.token)).j.nameChangesLeft, 0);
  assert.equal((await call('/me', 'PATCH', { bio: 'x'.repeat(161) }, u.token)).s, 400);
});
test('real name is private: saved for the owner, never in public profiles or admin lists', async () => {
  const a = await mk(), b = await mk();
  assert.equal((await call('/me', 'PATCH', { realName: 'Adithyan Dileep' }, a.token)).s, 200);
  assert.equal((await call('/me', 'GET', null, a.token)).j.realName, 'Adithyan Dileep');
  const pubView = (await call(`/users/${a.user.id}`, 'GET', null, b.token)).j; assert.equal(JSON.stringify(pubView).includes('Adithyan'), false);
  assert.equal((await call('/me', 'PATCH', { realName: 'abuse1' }, a.token)).s, 400);
  assert.equal((await call('/me', 'PATCH', { realName: 'x'.repeat(61) }, a.token)).s, 400);
  const admin = (await call('/admin/users', 'GET', null, db.users['u_1'] ? Object.keys(db.tokens).find(t => db.tokens[t] === 'u_1') : null)).j;
  assert.equal(JSON.stringify(admin).includes('Adithyan'), false);
});
