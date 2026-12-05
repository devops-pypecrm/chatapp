// Fuzz: random and malformed input on every REST route and every WebSocket message type. Server must stay up, never 5xx, never corrupt balances.
const test = require('node:test'); const assert = require('node:assert');
const H = require('./_h')(6e12);
const { call, mk, open, until, send } = H;
test.before(() => H.start()); test.after(() => H.stop());
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const junk = (d = 0) => pick([null, undefined, 0, -1, 1.5, 1e308, NaN, '', 'x', 'a'.repeat(1000), '__proto__', '\u0000', '😀', true, false, [], {}, () => 1, d < 2 ? [junk(d + 1), junk(d + 1)] : 1, d < 2 ? { a: junk(d + 1), t: junk(d + 1), to: junk(d + 1) } : 0, "'; DROP TABLE users;--", '<script>x</script>', '../../etc/passwd'].map(x => typeof x === 'function' ? 1 : x));
const noFn = (v) => v === undefined ? null : v;
test('F1 REST fuzz: 3000 random requests across all routes, no 5xx', async () => {
  const admin = await mk(), a = await mk({ coins: 1000 }), b = await mk(); await call('/host', 'POST', { on: true, mode: 'audio' }, b.token);
  const routes = ['/me', '/users/' + b.user.id, '/host', '/host/earnings', '/online', '/daily/claim', '/follow/' + b.user.id, '/friends/' + b.user.id, '/blocks/' + b.user.id, '/gifts/send', '/kyc', '/payouts', '/reports', '/rooms', '/rooms/x/join', '/making/rooms', '/making/x/join', '/making/x/rate', '/making/rj/apply', '/bookings', '/creators/apply', '/rtc/token', '/ai/chat', '/chats/' + b.user.id, '/admin/action', '/purchases/mock', '/me/verify-voice'];
  let bad = [];
  for (let i = 0; i < 3000; i++) {
    const p = pick(routes), m = pick(['GET', 'POST', 'PATCH', 'DELETE']), tok = pick([a.token, a.token, admin.token, undefined]);
    const body = JSON.stringify(pick([junk(), { giftId: junk(), to: junk(), roomId: junk(), seat: junk(), name: junk(), languages: junk(), upi: junk(), pan: junk(), fullName: junk(), targetId: junk(), reason: junk(), text: junk(), mode: junk(), on: junk(), userId: junk(), action: junk(), packId: junk(), sample: junk(), rating: junk(), stars: junk() }]));
    const r = await fetch(H.base + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: m === 'GET' ? undefined : body });
    if (r.status >= 500) bad.push(m + ' ' + p + ' ' + r.status + ' ' + (m === 'GET' ? '' : body.slice(0, 120)));
  }
  assert.deepEqual(bad.slice(0, 5), [], bad.length + ' 5xx responses');
  for (const u of Object.values(H.db.users)) { assert.ok(Number.isFinite(H.ledger.balance(u.id, 'coins')) && H.ledger.balance(u.id, 'coins') >= 0); assert.ok(Number.isFinite(H.ledger.balance(u.id, 'diamonds'))); }
});
test('F2 WebSocket fuzz: 5000 random frames of every type, connection and server survive', async () => {
  const a = await mk({ coins: 500 }), b = await mk(); await call('/host', 'POST', { on: true, mode: 'audio' }, b.token);
  const wa = await open(a), wb = await open(b); let errs = 0; wa.on('error', () => errs++);
  for (let i = 0; i < 5000; i++) {
    const t = pick(['match', 'join-host', 'cancel-match', 'signal', 'end', 'dm', 'x', junk(), '__proto__']);
    const o = pick([{ t, to: pick([b.user.id, junk()]), host: pick([b.user.id, junk()]), text: junk(), mode: junk(), language: junk(), callId: junk(), data: junk() }, junk()]);
    try { wa.send(pick([JSON.stringify(o), 'not json', '{', '[]', 'null', '123', '"str"'])); } catch {}
    if (i % 500 === 0) await new Promise(r => setTimeout(r, 20));
  }
  await new Promise(r => setTimeout(r, 300)); assert.ok(wa.readyState === 1, 'socket still open');
  assert.equal((await call('/me', 'GET', null, a.token)).s, 200, 'server alive');
  for (const u of Object.values(H.db.users)) assert.ok(H.ledger.balance(u.id, 'coins') >= 0, 'no negative balance'); wa.close(); wb.close();
});
