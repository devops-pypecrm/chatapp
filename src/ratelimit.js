// Fixed-window in-memory rate limiter. Use Redis (INCR + EXPIRE) when running more than one process.
const buckets = new Map();
setInterval(() => { const n = Date.now(); for (const [k, b] of buckets) if (b.reset < n) buckets.delete(k); }, 30000).unref();
function hit(key, limit, windowMs) {
  const n = Date.now(); let b = buckets.get(key);
  if (!b || b.reset < n) buckets.set(key, b = { c: 0, reset: n + windowMs });
  b.c++; return b.c <= limit;
}
const num = (k, d) => Number(process.env[k] || d);
const mw = (name, limit, windowMs, keyFn) => (req, res, next) => {
  if (hit(name + ':' + keyFn(req), num('RL_' + name.toUpperCase(), limit), windowMs)) return next();
  res.set('Retry-After', Math.ceil(windowMs / 1000)); res.status(429).json({ error: 'rate limited' });
};
const reset = (key) => buckets.delete(key);
module.exports = { hit, mw, reset, clear: () => buckets.clear() };
