// Shared harness for the suite: in-process server on an ephemeral port, fake clock, helpers.
const http = require('http'); const WebSocket = require('ws');
process.env.RL_OTP_IP = '1000000'; process.env.RL_VERIFY_IP = '1000000'; process.env.RL_USER = '1000000'; process.env.WS_MSGS_PER_10S = process.env.WS_MSGS_PER_10S || '1000000';
module.exports = (seed) => {
  let T = seed; global.__fakeNow = () => T;
  const { app } = require('../src/app'); const wsm = require('../src/ws'); const store = require('../src/store'); const ledger = require('../src/ledger'); const making = require('../src/making');
  const H = { db: store.db, idx: store.idx, ledger, making, wsm, T: () => T, adv: (ms) => { T += ms; }, port: 0, base: '' };
  let server;
  H.start = async () => { server = http.createServer(app); wsm.attach(server); await new Promise(r => server.listen(0, r)); H.port = server.address().port; H.base = 'http://127.0.0.1:' + H.port; };
  H.stop = () => { server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); };
  H.call = async (p, m = 'GET', b, t, raw) => { const r = await fetch(H.base + '/api' + p, { method: m, headers: { ...(raw ? {} : { 'content-type': 'application/json' }), ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: raw ? b : (b && m !== 'GET') ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
  let n = 0; const pre = String(seed).slice(0, 2);
  H.mk = async (o = {}) => { const phone = '+91' + (90 + (+pre % 9)) + String(10000000 + ++n + (o.off || 0)); await H.call('/auth/otp', 'POST', { phone }); const r = await H.call('/auth/verify', 'POST', { phone, otp: '123456', dob: '1998-05-05' }); await H.call('/me', 'PATCH', { gender: o.gender || 'male', languages: ['Hindi'] }, r.j.token); if (o.coins) H.ledger.add(r.j.user.id, 'coins', o.coins, 'purchase-mock'); return r.j; };
  H.open = (u) => new Promise((res, rej) => { const w = new WebSocket(`ws://127.0.0.1:${H.port}/ws?token=${u.token}`); w.msgs = []; w.on('message', d => { try { w.msgs.push(JSON.parse(d)); } catch {} }); w.on('open', () => res(w)); w.on('error', rej); w.on('unexpected-response', () => rej(new Error('rejected'))); });
  H.until = async (f, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 10)); } throw new Error('timeout'); };
  H.send = (w, o) => w.send(JSON.stringify(o));
  H.bal = (u, c = 'coins') => ledger.balance(u.user.id, c);
  return H;
};
