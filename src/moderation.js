// MOCK moderation: keyword filter on text. Real: audio/video AI + human queue (see docs).
const { db, id, save } = require('./store');
const { BAD_WORDS } = require('./config');
const checkText = (t) => BAD_WORDS.some(w => String(t).toLowerCase().includes(w));
function strike(userId, reason) {
  const u = db.users[userId]; if (!u) return;
  u.strikes = (u.strikes || 0) + 1;
  if (u.strikes >= 3) u.status = 'suspended';
  db.actions.push({ id: id('ma'), userId, action: u.status === 'suspended' ? 'auto-suspend' : 'auto-warn', reason, by: 'system', ts: Date.now() }); save();
}
module.exports = { checkText, strike };
