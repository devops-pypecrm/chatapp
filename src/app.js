const express = require('express');
const { db, id, save, idx, indexUser, indexFollow, tkey } = require('./store');
const rl = require('./ratelimit');
const storage = require('./storage');
const C = require('./config');
const ledger = require('./ledger');
const mod = require('./moderation');
const otp = require('./otp');

const A = express.Router();
const ok = (res, d) => res.json(d), bad = (res, m, c = 400) => res.status(c).json({ error: m });
const stats = (u) => ({ followers: idx.followers.get(u.id) || 0, following: idx.following.get(u.id) || 0 });
const pub = (u) => ({ ...stats(u), id: u.id, name: u.name, avatar: u.photo || u.avatar, emoji: u.avatar, photo: u.photo || null, gender: u.gender, languages: u.languages, interests: u.interests, bio: u.bio, verified: u.verified, role: u.role, strikes: u.strikes || 0 });

function auth(req, res, next) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  const uid = db.tokens[t]; const u = uid && db.users[uid];
  if (!u) return bad(res, 'unauthorized', 401);
  if (u.status === 'suspended') return bad(res, 'account suspended', 403);
  req.user = u;
  if (!rl.hit('u:' + u.id, Number(process.env.RL_USER || 300), 60000)) return bad(res, 'rate limited', 429);
  next();
}
const role = (...r) => (req, res, next) => r.includes(req.user.role) ? next() : bad(res, 'forbidden', 403);

A.get('/config', (q, res) => ok(res, { realOtp: otp.real(), phoneLogin: otp.enabled(), googleClientId: process.env.GOOGLE_CLIENT_ID ? process.env.GOOGLE_CLIENT_ID.split(',')[0] : null, prices: C.PRICES, hostSharePct: Number(process.env.HOST_SHARE_PCT ?? 20), media: !!process.env.LIVEKIT_URL, languages: C.LANGUAGES, coinPacks: C.COIN_PACKS, gifts: C.GIFTS, icebreakers: C.ICEBREAKERS }));

// --- Auth: phone OTP (MOCK: fixed code) ---
const ipKey = (req) => req.ip;
A.post('/auth/otp', rl.mw('otp_ip', 30, 60000, ipKey), async (req, res) => { const { phone } = req.body; if (!/^\+?\d{10,13}$/.test(phone || '')) return bad(res, 'invalid phone'); try { const r = await otp.send(phone); ok(res, { sent: true, ...(r.mock ? { demoHint: 'MOCK OTP is ' + C.DEMO_OTP } : {}) }); } catch (e) { bad(res, e.message, e.code || 500); } });
A.post('/auth/verify', rl.mw('verify_ip', 120, 60000, ipKey), async (req, res) => {
  if (!otp.enabled()) return bad(res, 'phone login is disabled', 404);
  const { phone, otp: code, dob } = req.body;
  if (typeof phone !== 'string' || !/^\+?\d{10,13}$/.test(phone)) return bad(res, 'invalid phone');
  const akey = 'vfail:' + phone;
  if (!rl.hit('vtry:' + phone, Number(process.env.RL_VERIFY_PHONE || 5), 600000)) return bad(res, 'too many attempts, try later', 429);
  if (!(await otp.verify(phone, String(code || '')))) return bad(res, 'wrong otp');
  rl.reset('vtry:' + phone);
  login(res, phone, dob);
});
// Find the account by its login key, or create it (18+ check on signup), then issue a session token.
// `key` is the phone number for OTP users and 'g:<google sub>' for Google users (users.phone is the unique login key column).
function login(res, key, dob, extra = {}) {
  let u = idx.byPhone.get(key);
  if (!u) {
    const age = (Date.now() - new Date(dob)) / 3.156e10;
    if (!dob || isNaN(age)) return bad(res, 'dob required for signup');
    if (age < 18) return bad(res, 'must be 18+', 403);
    const first = db.seq === 1 && Object.keys(db.users).length === 0;
    const uid = id('u');
    u = db.users[uid] = { id: uid, phone: key, ...extra, dob, name: 'User' + uid.split('_')[1], avatar: '🙂', languages: [], interests: [], bio: '', verified: false, role: first ? 'admin' : 'user', status: 'active', consent: { terms: 1, privacy: 1, ts: Date.now() }, online: false };
    indexUser(u); ledger.add(uid, 'coins', 20, 'signup-bonus');
  } else if (extra.email && u.email !== extra.email) u.email = extra.email;
  if (u.status === 'suspended') return bad(res, 'account suspended', 403);
  const token = 't' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  db.tokens[token] = u.id; save(); ok(res, { token, user: pub(u), isNew: !u.languages.length });
}

// --- Auth: Google Sign-In. The app sends the Google ID token; we check its signature, audience and expiry. ---
const gclient = new (require('google-auth-library').OAuth2Client)();
A.post('/auth/google', rl.mw('google_ip', 120, 60000, ipKey), async (req, res) => {
  const aud = process.env.GOOGLE_CLIENT_ID;
  if (!aud) return bad(res, 'google login is not configured', 404);
  const { idToken, dob } = req.body;
  if (typeof idToken !== 'string' || idToken.length > 4096) return bad(res, 'idToken required');
  let p;
  try { p = (await gclient.verifyIdToken({ idToken, audience: aud.split(',') })).getPayload(); } catch { return bad(res, 'invalid google token', 401); }
  if (!p || !p.sub || p.email_verified === false) return bad(res, 'invalid google token', 401);
  login(res, 'g:' + p.sub, dob, { email: p.email || null, authProvider: 'google' });
});
A.get('/me', auth, (req, res) => ok(res, { ...pub(req.user), coins: ledger.balance(req.user.id, 'coins'), diamonds: ledger.balance(req.user.id, 'diamonds'), realName: req.user.realName || '', nameChangesLeft: req.user.nameSet ? Math.max(0, 1 - (req.user.nameChanges || 0)) : 1, datesCompleted: req.user.datesCompleted || 0, rjStatus: req.user.rjStatus || 'none' }));
A.patch('/me', auth, (req, res) => {
  const { name, avatar, languages, interests, bio, gender } = req.body; const u = req.user;
  if (gender !== undefined && !['male', 'female', 'other'].includes(gender)) return bad(res, 'bad gender');
  if (languages && (languages.length > 3 || languages.some(l => !C.LANGUAGES.includes(l)))) return bad(res, 'max 3 valid languages');
  if ([name, bio].some(x => x && mod.checkText(x))) return bad(res, 'text not allowed');
  const { realName } = req.body;
  if (realName !== undefined && (typeof realName !== 'string' || realName.length > 60 || mod.checkText(realName))) return bad(res, 'bad real name');
  if (name !== undefined) {
    if (typeof name !== 'string' || name.trim().length < 2 || name.length > 24) return bad(res, 'nickname must be 2 to 24 characters');
    if (name !== u.name) { // first set is free, after that the nickname can be changed once
      if (u.nameSet) { if ((u.nameChanges || 0) >= 1) return bad(res, 'nickname can only be changed once', 403); u.nameChanges = (u.nameChanges || 0) + 1; }
      u.nameSet = true;
    }
  }
  if (bio !== undefined && (typeof bio !== 'string' || bio.length > 160)) return bad(res, 'bio max 160 characters');
  Object.assign(u, JSON.parse(JSON.stringify({ name, avatar, languages, interests, bio, gender, realName }))); save(); ok(res, pub(u));
});
// Profile photo: raw image body (jpeg/png/webp, max 2 MB). Type is detected from the bytes, not the header.
A.post('/me/photo', auth, rl.mw('photo', 10, 60000, (req) => req.ip), express.raw({ type: () => true, limit: storage.MAX_BYTES }), async (req, res) => {
  const b = req.body; if (!Buffer.isBuffer(b) || !b.length) return bad(res, 'image required');
  const mime = storage.sniff(b); if (!mime) return bad(res, 'only JPEG, PNG or WebP images are allowed', 415);
  try { const old = req.user.photo; req.user.photo = await storage.put(b, mime, req.user.id); save(); storage.remove(old); ok(res, pub(req.user)); } catch (e) { bad(res, 'upload failed', 500); }
});
A.delete('/me/photo', auth, async (req, res) => { const old = req.user.photo; req.user.photo = null; save(); await storage.remove(old); ok(res, pub(req.user)); });
// Voice verification (MOCK: accepts any submission with a "sample" string)
A.post('/me/verify-voice', auth, (req, res) => { if (!req.body.sample) return bad(res, 'sample required'); req.user.verified = true; save(); ok(res, { verified: true, note: 'MOCK: real liveness/voice check goes here' }); });
A.delete('/me', auth, (req, res) => { req.user.status = 'deleting'; req.user.deleteAt = Date.now() + 30 * 864e5; delete db.tokens[(req.headers.authorization || '').replace('Bearer ', '')]; save(); ok(res, { scheduled: true, graceDays: 30 }); });
A.get('/users/:id', auth, (req, res) => { const u = db.users[req.params.id]; u ? ok(res, pub(u)) : bad(res, 'not found', 404); });

// --- Media token (LiveKit). MOCK when LIVEKIT_* not set: client shows the stub screen. ---
A.post('/rtc/token', auth, async (req, res) => {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) return ok(res, { mock: true });
  const mk = db.making && db.making[req.body.roomId];
  const room = mk ? { id: mk.id, type: 'making' } : db.rooms[req.body.roomId]; if (!room || (mk ? mk.status === 'ended' : !room.live)) return bad(res, 'room not live', 404);
  const isConnect = room.type === 'connect';
  if (isConnect && ![room.a, room.b].includes(req.user.id)) return bad(res, 'not in this call', 403);
  if (mk && ![mk.seats.rj, mk.seats.boy, mk.seats.girl].includes(req.user.id)) return bad(res, 'not in this room', 403);
  const speaker = isConnect || !!mk || (room.speakers || []).includes(req.user.id);
  const { AccessToken } = require('livekit-server-sdk');
  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, { identity: req.user.id, ttl: '2h' });
  at.addGrant({ room: room.id, roomJoin: true, canPublish: speaker, canSubscribe: true, canPublishData: true });
  ok(res, { mock: false, url: LIVEKIT_URL, token: await at.toJwt() });
});

// --- Host mode: any user can open ONE 1:1 room (audio or video). Joiners pay, the host earns HOST_SHARE_PCT of the charge as diamonds. ---
A.post('/host', auth, (req, res) => {
  const { on, mode } = req.body; const u = req.user;
  if (on === false) { u.host = { on: false, mode: (u.host || {}).mode || 'audio' }; save(); return ok(res, { host: u.host }); }
  if (!['audio', 'video'].includes(mode)) return bad(res, 'mode must be audio or video');
  if (mode === 'video' && !u.verified) return bad(res, 'verify your voice first to host video', 403);
  u.host = { on: true, mode, since: Date.now() }; save(); ok(res, { host: u.host, sharePct: Number(process.env.HOST_SHARE_PCT ?? 20) });
});
A.get('/host/earnings', auth, (req, res) => {
  const all = (idx.txs.get(req.user.id) || []).filter(e => e.reason === 'host-earning');
  ok(res, { host: req.user.host || { on: false }, sharePct: Number(process.env.HOST_SHARE_PCT ?? 20), diamonds: ledger.balance(req.user.id, 'diamonds'), inr: ledger.balance(req.user.id, 'diamonds') * C.DIAMOND_INR, recent: all.slice(-20).reverse(), recentTotal: all.reduce((s, e) => s + e.amount, 0) });
});
// --- Online users (Connect Rooms bubbles) and recents ---
A.get('/online', auth, (req, res) => {
  const real = [...idx.online].map(i => db.users[i]).filter(u => u && u.host && u.host.on && u.id !== req.user.id && u.status === 'active' && !idx.blockSet.has(u.id + '>' + req.user.id) && !idx.blockSet.has(req.user.id + '>' + u.id)).slice(0, 200).map(u => ({ ...pub(u), mode: u.host.mode, language: (u.languages || [])[0] || 'Hindi' }));
  const demo = process.env.NODE_ENV === 'production' ? [] : C.DEMO_PERSONAS.map(([name, language, avatar], i) => ({ id: 'demo_' + i, name, avatar, language, mode: i % 3 === 2 ? 'video' : 'audio', demo: true, verified: i % 2 === 0 }));
  ok(res, [...real, ...demo]);
});
A.get('/recents', auth, (req, res) => ok(res, Object.values(db.rooms).filter(r => r.type === 'connect' && (r.a === req.user.id || r.b === req.user.id)).sort((x, y) => y.ts - x.ts).slice(0, 30).map(r => { const o = db.users[r.a === req.user.id ? r.b : r.a]; return { id: r.id, mode: r.mode, language: r.language, ts: r.ts, peer: o && pub(o) }; })));

// --- Daily coins, follow, chat list ---
A.get('/daily', auth, (req, res) => { const last = db.daily[req.user.id] || 0; const next = last + 864e5; ok(res, { amount: C.DAILY_COINS, canClaim: Date.now() >= next, nextAt: next }); });
A.post('/daily/claim', auth, (req, res) => { const last = db.daily[req.user.id] || 0; if (Date.now() < last + 864e5) return bad(res, 'already claimed'); db.daily[req.user.id] = Date.now(); ledger.add(req.user.id, 'coins', C.DAILY_COINS, 'daily-free'); save(); ok(res, { claimed: C.DAILY_COINS }); });
A.post('/follow/:id', auth, (req, res) => { if (!db.users[req.params.id] || req.params.id === req.user.id) return bad(res, 'bad target'); { const f = { a: req.user.id, b: req.params.id }; if (indexFollow(f)) db.follows.push(f); } save(); ok(res, { ok: true }); });
A.get('/chats', auth, (req, res) => { const m = new Map(); for (const x of (idx.userMsgs.get(req.user.id) || [])) { const peer = x.from === req.user.id ? x.to : x.from; m.set(peer, { peer: db.users[peer] && pub(db.users[peer]), last: x.text, mine: x.from === req.user.id, ts: x.ts }); } ok(res, [...m.values()].filter(c => c.peer).sort((a, b) => b.ts - a.ts)); });
A.get('/transactions', auth, (req, res) => ok(res, ledger.recent(req.user.id, 50)));

// --- Friends / blocks ---
A.post('/friends/:id', auth, (req, res) => { if (!db.users[req.params.id]) return bad(res, 'not found', 404); if (!idx.friendSet.has(req.user.id + '>' + req.params.id)) { idx.friendSet.add(req.user.id + '>' + req.params.id); db.friends.push({ a: req.user.id, b: req.params.id }); } save(); ok(res, { ok: true }); });
A.get('/friends', auth, (req, res) => ok(res, db.friends.filter(f => f.a === req.user.id && db.users[f.b]).map(f => ({ ...pub(db.users[f.b]), online: !!db.users[f.b].online }))));
A.post('/blocks/:id', auth, (req, res) => { if (!db.users[req.params.id] || req.params.id === req.user.id) return bad(res, 'bad target'); if (!idx.blockSet.has(req.user.id + '>' + req.params.id)) { idx.blockSet.add(req.user.id + '>' + req.params.id); db.blocks.push({ a: req.user.id, b: req.params.id }); } save(); ok(res, { ok: true }); });
A.get('/blocks', auth, (req, res) => ok(res, db.blocks.filter(b => b.a === req.user.id)));

// --- Rooms: radio, making, damshara (connect rooms are created by the matcher in ws.js) ---
A.post('/rooms', auth, (req, res) => {
  const { type, title, language } = req.body;
  if (!['radio', 'making', 'damshara'].includes(type)) return bad(res, 'bad type');
  if (!C.LANGUAGES.includes(language)) return bad(res, 'bad language');
  if (mod.checkText(title || '')) return bad(res, 'title not allowed');
  const rid = id('r');
  db.rooms[rid] = { id: rid, type, title: title || type, language, host: req.user.id, speakers: [req.user.id], listeners: [], queue: [], chat: [], live: true, started: Date.now(), peak: 1, maxSpeakers: type === 'radio' ? 6 : type === 'making' ? 10 : 5, game: null, giftsEarned: 0 };
  save(); ok(res, db.rooms[rid]);
});
A.get('/rooms', auth, (req, res) => ok(res, Object.values(db.rooms).filter(r => r.live && r.type !== 'connect' && db.users[r.host] && (!req.query.type || r.type === req.query.type) && (!req.query.language || r.language === req.query.language)).map(r => ({ id: r.id, type: r.type, title: r.title, language: r.language, host: pub(db.users[r.host]), speakers: r.speakers.length, listeners: r.listeners.length }))));
A.get('/rooms/:id', auth, (req, res) => { const r = db.rooms[req.params.id]; r ? ok(res, r) : bad(res, 'not found', 404); });
A.post('/rooms/:id/join', auth, (req, res) => { const r = db.rooms[req.params.id]; if (!r || !r.live) return bad(res, 'not live', 404); const u = req.user.id; if (!r.listeners.includes(u) && !r.speakers.includes(u)) r.listeners.push(u); r.peak = Math.max(r.peak, r.listeners.length + r.speakers.length); save(); ok(res, r); });
A.post('/rooms/:id/speak-request', auth, (req, res) => { const r = db.rooms[req.params.id]; if (!r) return bad(res, 'not found', 404); if (!r.queue.includes(req.user.id)) r.queue.push(req.user.id); save(); ok(res, { position: r.queue.indexOf(req.user.id) + 1 }); });
A.post('/rooms/:id/approve/:uid', auth, (req, res) => {
  const r = db.rooms[req.params.id]; if (!r || r.host !== req.user.id) return bad(res, 'host only', 403);
  if (r.speakers.length >= r.maxSpeakers) return bad(res, 'speaker limit reached');
  r.queue = r.queue.filter(x => x !== req.params.uid); r.listeners = r.listeners.filter(x => x !== req.params.uid); r.speakers.push(req.params.uid); save(); ok(res, r);
});
A.post('/rooms/:id/remove/:uid', auth, (req, res) => { const r = db.rooms[req.params.id]; if (!r || r.host !== req.user.id) return bad(res, 'host only', 403); r.speakers = r.speakers.filter(x => x !== req.params.uid || x === r.host); save(); ok(res, r); });
A.post('/rooms/:id/chat', auth, (req, res) => {
  const r = db.rooms[req.params.id]; if (!r) return bad(res, 'not found', 404);
  if (mod.checkText(req.body.text)) { mod.strike(req.user.id, 'room chat violation'); return bad(res, 'message blocked'); }
  r.chat.push({ from: req.user.id, name: req.user.name, text: String(req.body.text).slice(0, 300), ts: Date.now() }); save(); ok(res, { ok: true });
});
A.post('/rooms/:id/icebreaker', auth, (req, res) => { const r = db.rooms[req.params.id]; if (!r || r.host !== req.user.id) return bad(res, 'host only', 403); const q = C.ICEBREAKERS[Math.floor(Math.random() * C.ICEBREAKERS.length)]; r.chat.push({ from: 'system', name: 'RJ', text: q, ts: Date.now() }); save(); ok(res, { q }); });
A.post('/rooms/:id/end', auth, (req, res) => { const r = db.rooms[req.params.id]; if (!r || r.host !== req.user.id) return bad(res, 'host only', 403); r.live = false; save(); ok(res, { durationMin: Math.round((Date.now() - r.started) / 6e4), peak: r.peak, giftsEarned: r.giftsEarned }); });
// Damshara game: host starts, actor gets word, guesser guesses
A.post('/rooms/:id/game/start', auth, (req, res) => {
  const r = db.rooms[req.params.id]; if (!r || r.type !== 'damshara' || r.host !== req.user.id) return bad(res, 'host of damshara only', 403);
  const players = r.speakers.filter(s => s !== r.host); if (players.length < 4) return bad(res, 'need 4 players plus host');
  const words = C.WORDS[r.language] || C.WORDS.English;
  r.game = { teams: [{ actor: players[0], guesser: players[1], score: 0 }, { actor: players[2], guesser: players[3], score: 0 }], turn: 0, word: words[0], words, idx: 0, round: 1 }; save(); ok(res, { ...r.game, word: undefined });
});
A.get('/rooms/:id/game/word', auth, (req, res) => { const r = db.rooms[req.params.id]; const g = r && r.game; if (!g) return bad(res, 'no game'); g.teams[g.turn].actor === req.user.id ? ok(res, { word: g.word }) : bad(res, 'actor only', 403); });
A.post('/rooms/:id/game/score', auth, (req, res) => { const r = db.rooms[req.params.id]; const g = r && r.game; if (!g || r.host !== req.user.id) return bad(res, 'host only', 403); if (req.body.correct) g.teams[g.turn].score++; g.turn = (g.turn + 1) % 2; g.idx++; g.word = g.words[g.idx % g.words.length]; if (g.turn === 0) g.round++; save(); ok(res, { scores: g.teams.map(t => t.score), round: g.round }); });

// --- Wallet / gifts ---
A.get('/wallet', auth, (req, res) => ok(res, { coins: ledger.balance(req.user.id, 'coins'), diamonds: ledger.balance(req.user.id, 'diamonds'), history: ledger.recent(req.user.id, 30) }));
// MOCK purchase: credits coins without payment. Real: Razorpay / Play Billing / StoreKit receipt verification.
A.post('/purchases/mock', auth, (req, res) => { if (process.env.NODE_ENV === 'production' && process.env.ALLOW_MOCK_PURCHASE !== '1') return bad(res, 'mock purchases are disabled in production', 404); const p = C.COIN_PACKS.find(x => x.id === req.body.packId); if (!p) return bad(res, 'bad pack'); ledger.add(req.user.id, 'coins', p.coins, 'purchase-mock', p.id); ok(res, { coins: ledger.balance(req.user.id, 'coins') }); });
A.post('/gifts/send', auth, (req, res) => {
  const g = C.GIFTS.find(x => x.id === req.body.giftId); const to = db.users[req.body.to];
  if (!g || !to) return bad(res, 'bad gift or recipient'); if (to.id === req.user.id) return bad(res, 'cannot gift yourself');
  if (ledger.balance(req.user.id, 'coins') < g.coins) return bad(res, 'insufficient coins', 402);
  const ref = id('gt'); const diamonds = Math.floor(g.coins * (1 - C.PLATFORM_CUT) * C.COINS_TO_DIAMONDS);
  ledger.add(req.user.id, 'coins', -g.coins, 'gift-sent', ref); ledger.add(to.id, 'diamonds', diamonds, 'gift-received', ref); ledger.add('platform', 'coins', g.coins - diamonds, 'platform-cut', ref);
  if (req.body.roomId && db.rooms[req.body.roomId]) { const r = db.rooms[req.body.roomId]; r.giftsEarned += diamonds; r.chat.push({ from: 'system', name: 'gift', text: `${req.user.name} sent ${g.emoji} ${g.name}`, ts: Date.now() }); }
  db.gifts.push({ id: ref, from: req.user.id, to: to.id, gift: g.id, ts: Date.now() }); save(); ok(res, { sent: g, coins: ledger.balance(req.user.id, 'coins') });
});
// KYC + payouts (MOCK KYC: format check only)
A.post('/kyc', auth, (req, res) => { const { pan, fullName } = req.body; if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan || '') || !fullName) return bad(res, 'invalid PAN or name'); db.kyc[req.user.id] = { pan: pan.slice(0, 2) + '***' + pan.slice(-2), fullName, status: 'verified-mock' }; save(); ok(res, db.kyc[req.user.id]); });
A.post('/payouts', auth, (req, res) => {
  if (!db.kyc[req.user.id]) return bad(res, 'KYC required', 403);
  const d = ledger.balance(req.user.id, 'diamonds'); const inr = d * C.DIAMOND_INR; const { upi } = req.body;
  if (!/^[\w.-]+@[\w]+$/.test(upi || '')) return bad(res, 'invalid UPI id');
  if (inr < C.MIN_PAYOUT_INR) return bad(res, `minimum payout is INR ${C.MIN_PAYOUT_INR}; you have INR ${inr.toFixed(2)}`);
  const pid = id('po'); ledger.add(req.user.id, 'diamonds', -d, 'payout', pid);
  db.payouts.push({ id: pid, userId: req.user.id, upi, inr, status: 'pending', ts: Date.now() }); save(); ok(res, db.payouts.at(-1)); // MOCK: real = Razorpay X / Cashfree
});
A.get('/payouts', auth, (req, res) => ok(res, db.payouts.filter(p => p.userId === req.user.id)));

// --- Celeb connect ---
A.get('/creators', auth, (req, res) => ok(res, db.creators));
A.post('/creators/apply', auth, (req, res) => { if (!db.creators.find(c => c.userId === req.user.id)) db.creators.push({ userId: req.user.id, name: req.user.name, languages: req.user.languages, coinsPerMin: Number(req.body.coinsPerMin) || 20, rating: 5 }); save(); ok(res, { ok: true }); });
A.post('/bookings', auth, (req, res) => {
  const c = db.creators.find(x => x.userId === req.body.creatorId); const mins = Number(req.body.minutes);
  if (!c || !(mins > 0 && mins <= 60)) return bad(res, 'bad booking'); const cost = c.coinsPerMin * mins;
  if (ledger.balance(req.user.id, 'coins') < cost) return bad(res, 'insufficient coins', 402);
  const bid = id('bk'); ledger.add(req.user.id, 'coins', -cost, 'booking-hold', bid);
  db.bookings.push({ id: bid, userId: req.user.id, creatorId: c.userId, minutes: mins, cost, slot: req.body.slot, status: 'booked' }); save(); ok(res, db.bookings.at(-1));
});
A.get('/bookings', auth, (req, res) => ok(res, db.bookings.filter(b => b.userId === req.user.id || b.creatorId === req.user.id)));
A.post('/bookings/:id/cancel', auth, (req, res) => { const b = db.bookings.find(x => x.id === req.params.id && x.userId === req.user.id); if (!b || b.status !== 'booked') return bad(res, 'cannot cancel'); b.status = 'cancelled'; ledger.add(b.userId, 'coins', b.cost, 'booking-refund', b.id); save(); ok(res, b); });

// --- Chat (REST history; live via ws) ---
A.get('/chats/:uid', auth, (req, res) => ok(res, (idx.threads.get(tkey(req.user.id, req.params.uid)) || []).slice(-100)));

// --- AI companion (MOCK: canned replies; set LLM_API_KEY to wire a real model in src/ai.js) ---
A.post('/ai/chat', auth, async (req, res) => { const t = String(req.body.text || ''); if (mod.checkText(t)) return bad(res, 'message blocked'); ok(res, { label: 'AI', reply: require('./ai').reply(t) }); });

// --- Reports and admin ---
A.post('/reports', auth, (req, res) => { const { targetId, reason, context } = req.body; if (!db.users[targetId]) return bad(res, 'not found', 404); db.reports.push({ id: id('rp'), by: req.user.id, targetId, reason: String(reason || '').slice(0, 200), context: context || null, status: 'open', ts: Date.now() }); save(); ok(res, { ok: true }); });
const adm = [auth, role('admin', 'moderator')];
A.get('/admin/reports', ...adm, (req, res) => ok(res, db.reports.filter(r => r.status === 'open')));
A.get('/admin/users', ...adm, (req, res) => ok(res, Object.values(db.users).map(u => ({ ...pub(u), status: u.status, phone: u.phone.startsWith('g:') ? null : u.phone.slice(0, 3) + '*****' + u.phone.slice(-2), email: u.email ? u.email.replace(/^(.).*(@.*)$/, '$1***$2') : null }))));
A.post('/admin/action', ...adm, (req, res) => {
  const { userId, action, reportId } = req.body; const u = db.users[userId]; if (!u) return bad(res, 'not found', 404);
  if (!['warn', 'suspend', 'ban', 'unsuspend', 'dismiss'].includes(action)) return bad(res, 'bad action');
  if (action === 'warn') u.strikes = (u.strikes || 0) + 1; if (action === 'suspend' || action === 'ban') u.status = 'suspended'; if (action === 'unsuspend') u.status = 'active';
  if (reportId) { const r = db.reports.find(x => x.id === reportId); if (r) r.status = 'closed'; }
  db.actions.push({ id: id('ma'), userId, action, by: req.user.id, ts: Date.now() }); save(); ok(res, { ok: true });
});
A.get('/admin/audit', ...adm, (req, res) => ok(res, db.actions.slice(-100).reverse()));
A.get('/admin/payouts', ...adm, (req, res) => ok(res, db.payouts));
A.post('/admin/payouts/:id', ...adm, (req, res) => { const p = db.payouts.find(x => x.id === req.params.id); if (!p) return bad(res, 'not found', 404); if (p.status !== 'pending') return bad(res, 'payout already ' + p.status, 409);
  p.status = req.body.status === 'paid' ? 'paid' : 'failed'; if (p.status === 'failed') ledger.add(p.userId, 'diamonds', Math.round(p.inr / C.DIAMOND_INR), 'payout-refund', p.id); save(); ok(res, p); });

require('./making').mount(A, auth, adm);
const app = express();
app.use((req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); res.set('Access-Control-Allow-Headers', 'content-type, authorization'); res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS'); if (req.method === 'OPTIONS') return res.sendStatus(204); next(); });
app.set('trust proxy', process.env.TRUST_PROXY ? 1 : false);
app.use(express.json({ limit: '32kb' }));
app.use('/api', A);
app.use('/uploads', (q, r, n) => { r.set('X-Content-Type-Options', 'nosniff'); r.set('Cache-Control', 'public, max-age=31536000, immutable'); n(); }, express.static(storage.DIR));
// App downloads: published Android builds live in RELEASES_DIR (latest.json + baatchit-<version>.apk), written by scripts/publish-android.sh.
const RELEASES_DIR = process.env.RELEASES_DIR || require('path').join(__dirname, '..', 'releases');
app.get('/download', (q, r) => r.sendFile(require('path').join(__dirname, '..', 'public', 'download.html')));
app.use('/downloads', (q, r, n) => { r.set('X-Content-Type-Options', 'nosniff'); r.set('Cache-Control', q.path.endsWith('.json') ? 'no-store' : 'public, max-age=31536000, immutable'); n(); }, express.static(RELEASES_DIR, { index: false, dotfiles: 'deny' }));
app.use(express.static(require('path').join(__dirname, '..', 'public')));
app.use((e, req, res, next) => { if (e && e.type === 'entity.too.large') return res.status(413).json({ error: 'file too large' }); if (e && e.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad json' }); console.error(e); res.status(500).json({ error: 'server error' }); });
module.exports = { app, auth };
