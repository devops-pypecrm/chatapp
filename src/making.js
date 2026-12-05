// Making Rooms: 3-person voice "dates" (1 RJ host + 1 boy + 1 girl), 5 minutes each.
// A date counts for the boy and the girl only when the room runs the full 5 minutes with all three seated.
// 5 completed dates unlock the RJ application (audio sample, admin review within 48h).
const express = require('express');
const { db, id, save } = require('./store');
const mod = require('./moderation');
const ws = require('./ws');
const C = require('./config');

const DATE_MS = Number(process.env.MAKING_DATE_MS || 5 * 60 * 1000);
const DATES_NEEDED = 5;
const { now } = require('./clock');
db.making = db.making || {}; db.dates = db.dates || []; db.rjApps = db.rjApps || [];

const err = (res, m, c = 400) => res.status(c).json({ error: m });
const isRj = (u) => u.rjStatus === 'approved' || u.role === 'admin';
const level = (n) => n >= 100 ? 'STAR' : n >= 25 ? 'PRO' : 'NEWBIE';
const activeRoomOf = (uid) => Object.values(db.making).find(r => r.status !== 'ended' && (r.seats.rj === uid || r.seats.boy === uid || r.seats.girl === uid));
const rjStats = (uid) => { const rated = db.dates.filter(d => d.rjId === uid && d.rating); return { hosted: db.dates.filter(d => d.rjId === uid).length, rating: rated.length ? Math.round(rated.reduce((s, d) => s + d.rating, 0) / rated.length * 100) / 100 : 5 }; };
const person = (uid) => { const u = db.users[uid]; return u ? { id: u.id, name: u.name, avatar: u.avatar, gender: u.gender || null } : null; };
const view = (r) => { const s = rjStats(r.seats.rj); return { id: r.id, language: r.language, title: r.title, status: r.status, startedAt: r.startedAt || null, endsAt: r.endsAt || null, durationSec: DATE_MS / 1000, serverNow: now(), endReason: r.endReason || null, seats: { rj: person(r.seats.rj), boy: person(r.seats.boy), girl: person(r.seats.girl) }, rj: { verified: !!(db.users[r.seats.rj] || {}).verified, level: level(s.hosted), rating: s.rating, hosted: s.hosted } }; };
const members = (r) => [r.seats.rj, r.seats.boy, r.seats.girl].filter(Boolean);
const push = (r, t) => { const v = view(r); for (const u of members(r)) ws.sendTo(u, { t, room: v }); };

function finish(r, reason) {
  if (r.status === 'ended') return;
  const full = r.status === 'live' && r.seats.boy && r.seats.girl && r.seats.rj;
  r.status = 'ended'; r.endReason = reason; r.endedAt = now();
  if (reason === 'completed' && full) {
    if (!db.dates.some(d => d.roomId === r.id)) {
      db.dates.push({ id: id('dt'), roomId: r.id, boyId: r.seats.boy, girlId: r.seats.girl, rjId: r.seats.rj, ts: now(), rating: null });
      for (const uid of [r.seats.boy, r.seats.girl]) db.users[uid].datesCompleted = (db.users[uid].datesCompleted || 0) + 1;
    }
  }
  save(); push(r, 'making:ended');
}
// Server clock: ends overdue rooms. Exported so tests can drive it with a fake clock.
function tick() { for (const r of Object.values(db.making)) if (r.status === 'live' && now() >= r.endsAt) finish(r, 'completed'); }
setInterval(tick, 1000).unref();

function mount(A, auth, adm) {
  const R = express.Router();
  R.use(auth);
  R.get('/rooms', (req, res) => {
    const real = Object.values(db.making).filter(r => r.status === 'waiting' && (!req.query.language || r.language === req.query.language)).map(view);
    const demo = process.env.NODE_ENV === 'production' ? [] : C.DEMO_MAKING.map((d, i) => ({ id: 'demo_m' + i, demo: true, language: d.language, title: d.name, status: 'waiting', durationSec: DATE_MS / 1000, seats: { rj: { id: 'demo_rj' + i, name: d.name, avatar: d.avatar, gender: null }, boy: { id: 'demo_b' + i, name: 'Guest', avatar: '🙂', gender: 'male' }, girl: i % 3 === 0 ? { id: 'demo_g' + i, name: 'Guest', avatar: '👩', gender: 'female' } : null }, rj: { verified: i % 2 === 0, level: 'NEWBIE', rating: d.rating, hosted: 3 } }));
    res.json([...real, ...demo]);
  });
  R.post('/rooms', (req, res) => {
    const u = req.user; if (!isRj(u)) return err(res, 'only approved RJs can host', 403);
    if (!C.LANGUAGES.includes(req.body.language)) return err(res, 'bad language');
    if (mod.checkText(req.body.title || '')) return err(res, 'title not allowed');
    if (activeRoomOf(u.id)) return err(res, 'you are already in a making room', 409);
    const rid = id('mk'); const r = db.making[rid] = { id: rid, language: req.body.language, title: String(req.body.title || u.name).slice(0, 40), status: 'waiting', seats: { rj: u.id, boy: null, girl: null }, created: now() };
    save(); res.json(view(r));
  });
  R.get('/me', (req, res) => { const u = req.user; const n = u.datesCompleted || 0; const pending = db.rjApps.find(a => a.userId === u.id && a.status === 'pending'); const last = db.rjApps.filter(a => a.userId === u.id).at(-1); res.json({ datesCompleted: n, needed: DATES_NEEDED, remaining: Math.max(0, DATES_NEEDED - n), canApply: n >= DATES_NEEDED && !isRj(u) && !pending, isRj: isRj(u), rjStatus: pending ? 'pending' : (u.rjStatus || 'none'), lastApplication: last ? { status: last.status, ts: last.ts, decideByTs: last.ts + 48 * 36e5 } : null, current: activeRoomOf(u.id) ? view(activeRoomOf(u.id)) : null }); });
  R.post('/rj/apply', (req, res) => {
    const u = req.user; const n = u.datesCompleted || 0;
    if (isRj(u)) return err(res, 'already an RJ', 409);
    if (n < DATES_NEEDED) return res.status(403).json({ error: `complete ${DATES_NEEDED - n} more date(s) first`, remaining: DATES_NEEDED - n });
    if (db.rjApps.some(a => a.userId === u.id && a.status === 'pending')) return err(res, 'application already pending', 409);
    const sample = req.body.sample; if (typeof sample !== 'string' || !sample) return err(res, 'audio sample required');
    // MOCK storage: keeps only a short reference. Real: upload audio to object storage and store the URL.
    const a = { id: id('rj'), userId: u.id, status: 'pending', sampleRef: sample.slice(0, 120), ts: now() };
    db.rjApps.push(a); u.rjStatus = 'pending'; save(); res.json({ id: a.id, status: 'pending', decideByTs: a.ts + 48 * 36e5 });
  });
  R.post('/:id/join', (req, res) => {
    const r = db.making[req.params.id]; if (!r) return err(res, req.params.id.startsWith('demo_') ? 'demo room: no live RJ yet' : 'not found', 404);
    const u = req.user; const seat = req.body.seat;
    if (!['boy', 'girl'].includes(seat)) return err(res, 'bad seat');
    if (r.status !== 'waiting') return err(res, 'room not open', 409);
    if (!u.gender) return err(res, 'set your gender in profile first', 403);
    if ((seat === 'boy') !== (u.gender === 'male') || u.gender === 'other') return err(res, `the ${seat} seat is for ${seat === 'boy' ? 'male' : 'female'} users`, 403);
    if (activeRoomOf(u.id)) return err(res, 'you are already in a making room', 409);
    if (r.seats[seat]) return err(res, 'seat taken', 409);
    r.seats[seat] = u.id;
    if (r.seats.boy && r.seats.girl) { r.status = 'live'; r.startedAt = now(); r.endsAt = r.startedAt + DATE_MS; push(r, 'making:live'); } else push(r, 'making:update');
    save(); res.json(view(r));
  });
  R.post('/:id/leave', (req, res) => {
    const r = db.making[req.params.id]; const uid = req.user.id; if (!r || !members(r).includes(uid)) return err(res, 'not in this room', 404);
    if (r.status === 'ended') return res.json(view(r));
    if (r.status === 'live' || r.seats.rj === uid) return (finish(r, r.status === 'live' ? 'left' : 'cancelled'), res.json(view(r)));
    for (const s of ['boy', 'girl']) if (r.seats[s] === uid) r.seats[s] = null;
    push(r, 'making:update'); save(); res.json(view(r));
  });
  R.post('/:id/rate', (req, res) => {
    const d = db.dates.find(x => x.roomId === req.params.id); const st = Math.round(Number(req.body.stars));
    if (!d || ![d.boyId, d.girlId].includes(req.user.id)) return err(res, 'only date participants can rate', 403);
    if (!(st >= 1 && st <= 5)) return err(res, 'stars 1-5'); if (d.rating) return err(res, 'already rated', 409);
    d.rating = st; save(); res.json({ ok: true });
  });
  R.get('/:id', (req, res) => { const r = db.making[req.params.id]; r ? res.json(view(r)) : err(res, 'not found', 404); });
  A.use('/making', R);

  // Admin review of RJ applications
  A.get('/admin/rj-applications', ...adm, (req, res) => res.json(db.rjApps.filter(a => a.status === 'pending').map(a => ({ ...a, user: person(a.userId), datesCompleted: (db.users[a.userId] || {}).datesCompleted || 0 }))));
  A.post('/admin/rj-applications/:id', ...adm, (req, res) => {
    const a = db.rjApps.find(x => x.id === req.params.id); if (!a || a.status !== 'pending') return err(res, 'not found', 404);
    const ok = req.body.decision === 'approve'; if (!ok && req.body.decision !== 'reject') return err(res, 'decision approve|reject');
    a.status = ok ? 'approved' : 'rejected'; a.decidedBy = req.user.id; a.decidedAt = now();
    const u = db.users[a.userId]; u.rjStatus = a.status; if (ok && u.role === 'user') u.role = 'rj';
    db.actions.push({ id: id('ma'), userId: a.userId, action: 'rj-' + a.status, by: req.user.id, ts: now() }); save(); res.json(a);
  });
}
module.exports = { mount, tick, DATES_NEEDED };
