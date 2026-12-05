// WebSocket: matchmaking (connect rooms), 1:1 chat, WebRTC signaling relay (calls are signaling-only; media is P2P/stubbed).
const { WebSocketServer } = require('ws');
const { db, id, save, idx, indexMsg, tkey } = require('./store');
const mod = require('./moderation');
const ledger = require('./ledger');
const C = require('./config');
const { now } = require('./clock');
const conns = new Map(); // userId -> ws
const activeCalls = new Map(); // callId -> { a, b, price, nextBillAt }
const queue = []; // {userId, language, mode}
const sendTo = (to, m) => { const c = conns.get(to); if (c && c.readyState === 1) c.send(JSON.stringify(m)); };
// Billing model: the JOINER pays, the HOST earns a share (HOST_SHARE_PCT, default 20) of what the joiner is charged, credited as diamonds.
// Random matching: the user waiting in the queue is the host, the user who arrives and finds them is the joiner.
const sharePct = () => Math.min(100, Math.max(0, Number(process.env.HOST_SHARE_PCT ?? 20)));
function earn(host, coins, ref, reason) { const d = Math.floor(coins * sharePct() / 100 * C.COINS_TO_DIAMONDS); if (d > 0) ledger.add(host, 'diamonds', d, reason, ref); return d; }
function charge(c, callId) { ledger.add(c.joiner, 'coins', -c.price, 'call-minute', callId); ledger.add('platform', 'coins', c.price, 'call-revenue', callId); earn(c.host, c.price, callId, 'host-earning'); }
function billCall(call, price) { const c = { a: call.a, b: call.b, host: call.host, joiner: call.joiner, price, nextBillAt: now() + 60000 }; activeCalls.set(call.id, c); charge(c, call.id); }
const busy = (uid) => [...activeCalls.values()].some(c => c.a === uid || c.b === uid);
function startCall(hostId, joinerId, mode, language) {
  const call = { id: id('call'), a: hostId, b: joinerId, host: hostId, joiner: joinerId, mode, language, ts: Date.now() }; db.rooms[call.id] = { ...call, type: 'connect', live: true }; save();
  billCall(call, C.PRICES[mode]);
  const ice = C.ICEBREAKERS[0]; sendTo(hostId, { t: 'matched', call, peer: joinerId, icebreaker: ice, initiator: true, role: 'host' }); sendTo(joinerId, { t: 'matched', call, peer: hostId, icebreaker: ice, initiator: false, role: 'joiner' });
  return call;
}
function endCall(callId, reason) {
  const c = activeCalls.get(callId); activeCalls.delete(callId); if (db.rooms[callId]) { db.rooms[callId].live = false; db.rooms[callId].endReason = reason; }
  if (c) for (const u of [c.a, c.b]) sendTo(u, { t: 'ended', callId, reason });
}
function billingTick() {
  for (const [cid, c] of [...activeCalls]) {
    while (activeCalls.has(cid) && now() >= c.nextBillAt) {
      if (ledger.balance(c.joiner, 'coins') < c.price) { endCall(cid, 'coins'); break; }
      charge(c, cid); c.nextBillAt += 60000;
    }
  }
}
setInterval(billingTick, 1000).unref();
// Chat with a host: the first message to a host starts a stream. Free until the host replies; after that the JOINER pays chatCoins per block of chatMsgs messages and the host earns a share.
db.hostChats = db.hostChats || {};
function hostStream(from, to) {
  const k1 = from + '>' + to, k2 = to + '>' + from;
  if (db.hostChats[k1]) return db.hostChats[k1]; if (db.hostChats[k2]) return db.hostChats[k2];
  const target = db.users[to]; if (target && target.host && target.host.on) return (db.hostChats[k1] = { id: k1, joiner: from, host: to, hostReplied: false, ts: now() });
  return null;
}
function attach(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
  wss.on('connection', (ws, req) => {
    ws.on('error', () => {}); // oversize or malformed frames must never crash the process
    const token = new URL(req.url, 'http://x').searchParams.get('token'); const uid = db.tokens[token]; const u = db.users[uid];
    if (!u || u.status === 'suspended') return ws.close(4401);
    const old = conns.get(uid); if (old && old !== ws) { try { old.close(4000); } catch {} }
    conns.set(uid, ws); u.online = true; idx.online.add(uid);
    let wc = 0, wr = Date.now() + 10000; const WL = Number(process.env.WS_MSGS_PER_10S || 40);
    const send = (to, m) => { const c = conns.get(to); if (c && c.readyState === 1) c.send(JSON.stringify(m)); };
    ws.on('message', (raw) => {
      const n = Date.now(); if (n > wr) { wc = 0; wr = n + 10000; } if (++wc > WL) return send(uid, { t: 'error', error: 'slow down' });
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'match') { // {t:'match', language, mode:'audio'|'video'}
        if (m.mode === 'video' && !u.verified) return send(uid, { t: 'error', error: 'verify your voice first for video' });
        const price = C.PRICES[m.mode === 'video' ? 'video' : 'audio'];
        if (!C.PRICES[m.mode]) return send(uid, { t: 'error', error: 'bad mode' });
        const blocked = (a, b) => idx.blockSet.has(a + '>' + b) || idx.blockSet.has(b + '>' + a);
        const i = queue.findIndex(q => q.userId !== uid && q.language === m.language && q.mode === m.mode && !blocked(q.userId, uid));
        // Waiting in the queue is free (you are the host). Only the arriving joiner needs coins.
        if (i >= 0 && ledger.balance(uid, 'coins') < price) return send(uid, { t: 'error', error: 'insufficient coins', need: price, code: 'coins' });
        if (i >= 0) { const o = queue.splice(i, 1)[0]; startCall(o.userId, uid, m.mode, m.language); }
        else if (!queue.find(q => q.userId === uid)) { queue.push({ userId: uid, language: m.language, mode: m.mode }); send(uid, { t: 'queued' }); }
      }
      if (m.t === 'join-host') { // {t:'join-host', host}: join a host's room (audio or video, whatever the host offers). The joiner pays.
        const h = db.users[m.host]; if (!h || !h.host || !h.host.on || !idx.online.has(m.host) || m.host === uid) return send(uid, { t: 'error', error: 'host not available' });
        if (idx.blockSet.has(m.host + '>' + uid) || idx.blockSet.has(uid + '>' + m.host)) return send(uid, { t: 'error', error: 'host not available' });
        if (busy(m.host)) return send(uid, { t: 'error', error: 'host is busy' }); if (busy(uid)) return send(uid, { t: 'error', error: 'you are already in a call' });
        const mode = h.host.mode; if (mode === 'video' && !u.verified) return send(uid, { t: 'error', error: 'verify your voice first for video' });
        const price = C.PRICES[mode]; if (ledger.balance(uid, 'coins') < price) return send(uid, { t: 'error', error: 'insufficient coins', need: price, code: 'coins' });
        const qi = queue.findIndex(q => q.userId === m.host); if (qi >= 0) queue.splice(qi, 1);
        startCall(m.host, uid, mode, (h.languages || [])[0] || 'Hindi');
      }
      if (m.t === 'cancel-match') { const i = queue.findIndex(q => q.userId === uid); if (i >= 0) queue.splice(i, 1); }
      if (m.t === 'signal') send(m.to, { t: 'signal', from: uid, data: m.data }); // WebRTC offer/answer/ice relay
      if (m.t === 'end') { const rm = db.rooms[m.callId]; if (rm && rm.type === 'connect' && (rm.a === uid || rm.b === uid)) endCall(m.callId, 'hangup'); }
      if (m.t === 'dm') {
        if (typeof m.text !== 'string' || !m.text.trim() || !db.users[m.to] || m.to === uid) return send(uid, { t: 'error', error: 'bad message' });
        const blocked = idx.blockSet.has(m.to + '>' + uid) || idx.blockSet.has(uid + '>' + m.to); if (blocked) return send(uid, { t: 'error', error: 'blocked' });
        if (mod.checkText(m.text)) { mod.strike(uid, 'dm violation'); return send(uid, { t: 'error', error: 'message blocked' }); }
        // Billing. Host stream: free until the host replies, then the joiner pays per block and the host earns a share.
        // Otherwise: free until friends, then the sender pays per block. A message is never charged twice.
        let paid = false, payer = null, earner = null; const st = hostStream(uid, m.to);
        if (st) { if (uid === st.host) st.hostReplied = true; else if (st.hostReplied) { paid = true; payer = uid; earner = st.host; } }
        else if (idx.friendSet.has(uid + '>' + m.to)) { paid = true; payer = uid; }
        if (paid) {
          if ((idx.paidCnt.get(uid + '>' + m.to) || 0) % C.PRICES.chatMsgs === 0) {
            if (ledger.balance(payer, 'coins') < C.PRICES.chatCoins) return send(uid, { t: 'error', error: 'insufficient coins', need: C.PRICES.chatCoins, code: 'coins' });
            ledger.add(payer, 'coins', -C.PRICES.chatCoins, 'chat-block', m.to); ledger.add('platform', 'coins', C.PRICES.chatCoins, 'chat-revenue', uid);
            if (earner) earn(earner, C.PRICES.chatCoins, uid, 'host-earning');
          }
        }
        const msg = { id: id('m'), from: uid, to: m.to, paid, text: String(m.text).slice(0, 500), ts: Date.now() }; db.messages.push(msg); indexMsg(msg);
        // Chat is free until both people have replied: 4 messages total with both sides sending = auto friends.
        const thread = idx.threads.get(tkey(uid, m.to)) || [];
        const bothSent = thread.some(x => x.from === uid) && thread.some(x => x.from === m.to);
        if (thread.length >= 4 && bothSent && !idx.friendSet.has(uid + '>' + m.to)) { db.friends.push({ a: uid, b: m.to }); db.friends.push({ a: m.to, b: uid }); idx.friendSet.add(uid + '>' + m.to); idx.friendSet.add(m.to + '>' + uid); }
        save(); send(m.to, { t: 'dm', msg }); send(uid, { t: 'dm', msg });
      }
    });
    ws.on('close', () => { if (conns.get(uid) !== ws) return; for (const [cid, c] of activeCalls) if (c.a === uid || c.b === uid) endCall(cid, 'disconnect'); conns.delete(uid); u.online = false; idx.online.delete(uid); const i = queue.findIndex(q => q.userId === uid); if (i >= 0) queue.splice(i, 1); });
  });
}
module.exports = { attach, sendTo, billingTick, count: () => conns.size };
