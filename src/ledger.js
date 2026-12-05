// Append-only ledger. Balance = sum of entries (kept as running totals in an index). coins for users, diamonds for creators.
const { db, id, save, idx, indexLedger } = require('./store');
function add(userId, currency, amount, reason, ref) {
  const e = { id: id('le'), userId, currency, amount, reason, ref: ref || null, ts: Date.now() };
  db.ledger.push(e); indexLedger(e); save();
}
const balance = (userId, currency) => idx.bal.get(userId + '|' + currency) || 0;
const recent = (userId, n = 50) => (idx.txs.get(userId) || []).slice(-n).reverse();
module.exports = { add, balance, recent };
