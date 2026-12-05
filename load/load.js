// Load test: N users sign up, open a websocket, then run a mixed REST + WS workload for DURATION seconds.
// Usage: BASE=http://localhost:3111 USERS=1000 DURATION=30 node load/load.js
const WebSocket = require('ws');
const BASE = process.env.BASE || 'http://localhost:3111', N = +(process.env.USERS || 1000), DUR = +(process.env.DURATION || 30);
const LANGS = ['Hindi', 'Malayalam', 'Tamil', 'Telugu'];
const lat = {}, errs = {}; let total = 0, failed = 0;
const rec = (k, ms, ok, why) => { (lat[k] ||= []).push(ms); total++; if (!ok) { failed++; const e = k + ':' + why; errs[e] = (errs[e] || 0) + 1; } };
async function call(k, path, method = 'GET', body, token) {
  const t0 = performance.now();
  try {
    const r = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({}));
    rec(k, performance.now() - t0, r.ok, r.ok ? '' : r.status);
    return { ok: r.ok, status: r.status, j };
  } catch (e) { rec(k, performance.now() - t0, false, e.name === 'TimeoutError' ? 'timeout' : 'neterr'); return { ok: false, j: {} }; }
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const health = async () => (await (await fetch(BASE + '/healthz')).json());
async function pool(items, conc, fn) { let i = 0; await Promise.all(Array.from({ length: conc }, async () => { while (i < items.length) { const x = items[i++]; await fn(x); } })); }

(async () => {
  const users = Array.from({ length: N }, (_, i) => ({ i, phone: '+9188' + String(1000000 + i + (+process.env.PHONE_BASE || 0)).slice(-8), lang: LANGS[i % 4] }));
  const h0 = await health(); const t00 = performance.now();
  await pool(users, 50, async (u) => {
    await call('otp', '/auth/otp', 'POST', { phone: u.phone });
    const r = await call('verify', '/auth/verify', 'POST', { phone: u.phone, otp: '123456', dob: '1999-01-01' });
    if (!r.ok) return; u.token = r.j.token; u.id = r.j.user.id;
    await call('profile', '/me', 'PATCH', { name: 'U' + u.i, languages: [u.lang] }, u.token);
    await call('purchase', '/purchases/mock', 'POST', { packId: 'p200' }, u.token);
  });
  const ready = users.filter(u => u.token); const signupSecs = (performance.now() - t00) / 1000;
  console.log(`signup: ${ready.length}/${N} users in ${signupSecs.toFixed(1)}s`);
  // websockets
  let wsOk = 0, wsFail = 0, dmSent = 0, dmRecv = 0, matched = 0;
  const tw = performance.now();
  await pool(ready, 100, (u) => new Promise((res) => {
    const w = new WebSocket(BASE.replace('http', 'ws') + '/ws?token=' + u.token); let done = false;
    const fin = (ok) => { if (!done) { done = true; ok ? wsOk++ : wsFail++; res(); } };
    w.on('open', () => { u.ws = w; fin(true); }); w.on('error', () => fin(false)); w.on('close', () => fin(false));
    w.on('message', (m) => { let d; try { d = JSON.parse(m); } catch { return; } if (d.t === 'dm' && d.msg.from !== u.id) dmRecv++; if (d.t === 'matched') { matched++; setTimeout(() => u.ws.send(JSON.stringify({ t: 'end', to: d.peer, callId: d.call.id })), 300); } });
  }));
  console.log(`websockets: ${wsOk} open, ${wsFail} failed (${((performance.now() - tw) / 1000).toFixed(1)}s)`);
  const hosts = ready.filter((u, i) => i % 7 === 0); await pool(hosts, 50, (u) => call('POST /host', '/host', 'POST', { on: true, mode: 'audio' }, u.token));
  const h1 = await health();
  // workload
  const stop = Date.now() + DUR * 1000; let peakRss = h1.rssMB, peakLag = h1.lagMs;
  const mon = setInterval(async () => { try { const h = await health(); peakRss = Math.max(peakRss, h.rssMB); peakLag = Math.max(peakLag, h.lagMs); } catch {} }, 2000);
  await Promise.all(ready.map(async (u, idx) => {
    await sleep(Math.random() * 1500);
    const partner = ready[(idx + 1) % ready.length];
    while (Date.now() < stop) {
      const r = Math.random();
      if (r < .22) await call('GET /me', '/me', 'GET', null, u.token);
      else if (r < .37) await call('GET /online', '/online', 'GET', null, u.token);
      else if (r < .47) await call('GET /wallet', '/wallet', 'GET', null, u.token);
      else if (r < .55) await call('GET /rooms', '/rooms', 'GET', null, u.token);
      else if (r < .63) await call('GET /chats', '/chats', 'GET', null, u.token);
      else if (r < .70) await call('POST /gifts/send', '/gifts/send', 'POST', { giftId: 'rose', to: partner.id }, u.token);
      else if (r < .76) await call('POST /follow', '/follow/' + partner.id, 'POST', {}, u.token);
      else if (r < .84) await call('POST /daily/claim', '/daily/claim', 'POST', {}, u.token);
      else if (r < .88) await call('GET /making/rooms', '/making/rooms', 'GET', null, u.token);
      else if (r < .90) await call('GET /host/earnings', '/host/earnings', 'GET', null, u.token);
      else if (r < .93 && u.ws && u.ws.readyState === 1 && hosts.length) u.ws.send(JSON.stringify({ t: 'join-host', host: hosts[Math.floor(Math.random() * hosts.length)].id }));
      else if (r < .94 && u.ws && u.ws.readyState === 1) { u.ws.send(JSON.stringify({ t: 'dm', to: partner.id, text: 'hello ' + Math.random().toString(36).slice(2, 8) })); dmSent++; }
      else if (u.ws && u.ws.readyState === 1) u.ws.send(JSON.stringify({ t: 'match', language: u.lang, mode: 'audio' }));
      await sleep(500 + Math.random() * 1500);
    }
  }));
  clearInterval(mon); await sleep(1000);
  const h2 = await health();
  const rows = Object.entries(lat).map(([k, a]) => ({ endpoint: k, n: a.length, p50: +pct(a, .5).toFixed(0), p95: +pct(a, .95).toFixed(0), p99: +pct(a, .99).toFixed(0), max: +Math.max(...a).toFixed(0) }));
  console.table(rows);
  const all = Object.values(lat).flat();
  const nonLimited = Object.entries(errs).filter(([e]) => !/:(429|402)$/.test(e)).reduce((s, [, v]) => s + v, 0);
  console.log(JSON.stringify({ users: ready.length, wsOpen: wsOk, durationSec: DUR, requests: total, rps: +(total / (DUR + signupSecs)).toFixed(0), p95_ms_all: +pct(all, .95).toFixed(0), p99_ms_all: +pct(all, .99).toFixed(0), errorsTotal: failed, errorsExcluding429and402: nonLimited, errorBreakdown: errs, dmSent, dmRecv, callsMatched: matched, wsStillOpen: ready.filter(u => u.ws && u.ws.readyState === 1).length, server: { rssMB_start: h0.rssMB, rssMB_peak: peakRss, rssMB_end: h2.rssMB, eventLoopLagMs_peak: peakLag, wsConnections: h2.ws } }, null, 1));
  ready.forEach(u => u.ws && u.ws.close()); process.exit(0);
})();
