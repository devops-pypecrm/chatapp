// Google Sign-In: token checks, signup/login by Google account, 18+ gate, and phone login switched off in production.
const test = require('node:test'); const assert = require('node:assert'); const http = require('http');
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com'; process.env.RL_OTP_IP = '100000'; process.env.RL_VERIFY_IP = '100000';
// Stub Google's verifier: tokens 'good:<sub>:<email>' are valid for our audience, anything else is rejected.
const { OAuth2Client } = require('google-auth-library'); let lastAudience;
OAuth2Client.prototype.verifyIdToken = async function ({ idToken, audience }) {
  lastAudience = audience; const [k, sub, email] = idToken.split(':');
  if (k !== 'good') throw new Error('bad token');
  return { getPayload: () => ({ sub, email, email_verified: email !== 'unverified@x.com' }) };
};
const { app } = require('../src/app'); const { db } = require('../src/store');
let base, server;
test.before(async () => { server = http.createServer(app); await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(), 100); });
const call = async (p, b) => { const r = await fetch(base + '/api' + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json() }; };

test('google: new account needs 18+ dob, then logs in to the same account without dob', async () => {
  assert.equal((await call('/config')).j.googleClientId, process.env.GOOGLE_CLIENT_ID);
  assert.equal((await call('/auth/google', { idToken: 'good:111:a@x.com' })).s, 400);
  assert.equal((await call('/auth/google', { idToken: 'good:111:a@x.com', dob: '2015-01-01' })).s, 403);
  const r = await call('/auth/google', { idToken: 'good:111:a@x.com', dob: '1998-05-05' });
  assert.equal(r.s, 200); assert.ok(r.j.token); assert.equal(r.j.isNew, true);
  assert.deepEqual(lastAudience, [process.env.GOOGLE_CLIENT_ID]);
  const r2 = await call('/auth/google', { idToken: 'good:111:a@x.com' });
  assert.equal(r2.s, 200); assert.equal(r2.j.user.id, r.j.user.id); assert.notEqual(r2.j.token, r.j.token);
  assert.equal(db.users[r.j.user.id].email, 'a@x.com'); assert.equal(db.users[r.j.user.id].phone, 'g:111');
  const me = await fetch(base + '/api/me', { headers: { authorization: 'Bearer ' + r2.j.token } }); assert.equal(me.status, 200);
});

test('google: bad, missing, unverified tokens are refused', async () => {
  assert.equal((await call('/auth/google', { idToken: 'forged', dob: '1998-05-05' })).s, 401);
  assert.equal((await call('/auth/google', { dob: '1998-05-05' })).s, 400);
  assert.equal((await call('/auth/google', { idToken: 'good:222:unverified@x.com', dob: '1998-05-05' })).s, 401);
});

test('production without an SMS key: phone login is off, google still works', async () => {
  process.env.NODE_ENV = 'production';
  try {
    assert.equal((await call('/config')).j.phoneLogin, false);
    assert.equal((await call('/auth/otp', { phone: '+919000000001' })).s, 404);
    assert.equal((await call('/auth/verify', { phone: '+919000000001', otp: '123456', dob: '1998-05-05' })).s, 404);
    assert.equal((await call('/auth/google', { idToken: 'good:333:c@x.com', dob: '1998-05-05' })).s, 200);
  } finally { delete process.env.NODE_ENV; }
});
