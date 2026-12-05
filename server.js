const express = require('express');
const path = require('path');
const { open } = require('./db');
const auth = require('./auth');
const billing = require('./billing');
const { streamReply } = require('./llm');

function createApp(env = process.env, db = open(env.DB_FILE || path.join(__dirname, 'data', 'app.db'))) {
  const secret = env.JWT_SECRET || 'dev-secret-change-me';
  const freeLimit = Number(env.FREE_DAILY_MESSAGES || 15);
  const llm = env.__llm || streamReply;
  const app = express();
  const today = () => new Date().toISOString().slice(0, 10);

  // Stripe webhook needs the raw body, so it is mounted before express.json.
  app.post('/api/billing/webhook', express.raw({ type: '*/*' }), (req, res) => {
    const raw = req.body.toString();
    if (!env.STRIPE_WEBHOOK_SECRET || !billing.verifyWebhook(raw, req.headers['stripe-signature'], env.STRIPE_WEBHOOK_SECRET))
      return res.status(400).json({ error: 'bad signature' });
    const ev = JSON.parse(raw);
    const obj = ev.data?.object || {};
    if (ev.type === 'checkout.session.completed' && obj.client_reference_id)
      db.prepare("UPDATE users SET plan='pro', stripe_customer_id=? WHERE id=?").run(obj.customer || null, Number(obj.client_reference_id));
    if (ev.type === 'customer.subscription.deleted' && obj.customer)
      db.prepare("UPDATE users SET plan='free' WHERE stripe_customer_id=?").run(obj.customer);
    res.json({ received: true });
  });

  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  const requireUser = (req, res, next) => {
    const p = auth.verify((req.headers.authorization || '').replace(/^Bearer /, ''), secret);
    const user = p && db.prepare('SELECT * FROM users WHERE id=?').get(p.uid);
    if (!user) return res.status(401).json({ error: 'Not signed in' });
    req.user = user; next();
  };
  const usedToday = id => db.prepare('SELECT count FROM usage WHERE user_id=? AND day=?').get(id, today())?.count || 0;
  const me = u => ({ id: u.id, email: u.email, plan: u.plan,
    limit: u.plan === 'pro' ? null : freeLimit, used: usedToday(u.id) });

  app.post('/api/signup', (req, res) => {
    const { email, password } = req.body || {};
    if (!/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 8)
      return res.status(400).json({ error: 'Valid email and a password of 8+ characters required' });
    try {
      const r = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email.toLowerCase(), auth.hashPassword(password));
      const u = db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid);
      res.json({ token: auth.sign({ uid: u.id }, secret), user: me(u) });
    } catch { res.status(409).json({ error: 'Email already registered' }); }
  });
  app.post('/api/login', (req, res) => {
    const { email, password } = req.body || {};
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').toLowerCase());
    if (!u || !auth.verifyPassword(String(password || ''), u.password_hash)) return res.status(401).json({ error: 'Wrong email or password' });
    res.json({ token: auth.sign({ uid: u.id }, secret), user: me(u) });
  });
  app.get('/api/me', requireUser, (req, res) => res.json({ user: me(req.user), billing: billing.enabled(env) ? 'stripe' : 'demo' }));

  app.get('/api/conversations', requireUser, (req, res) =>
    res.json(db.prepare('SELECT id, title, created_at FROM conversations WHERE user_id=? ORDER BY id DESC').all(req.user.id)));
  app.post('/api/conversations', requireUser, (req, res) => {
    const r = db.prepare('INSERT INTO conversations (user_id) VALUES (?)').run(req.user.id);
    res.json({ id: Number(r.lastInsertRowid), title: 'New chat' });
  });
  const ownConv = (req, res) => {
    const c = db.prepare('SELECT * FROM conversations WHERE id=? AND user_id=?').get(Number(req.params.id), req.user.id);
    if (!c) res.status(404).json({ error: 'Not found' });
    return c;
  };
  app.get('/api/conversations/:id/messages', requireUser, (req, res) => {
    if (!ownConv(req, res)) return;
    res.json(db.prepare('SELECT role, content FROM messages WHERE conversation_id=? ORDER BY id').all(Number(req.params.id)));
  });
  app.delete('/api/conversations/:id', requireUser, (req, res) => {
    if (!ownConv(req, res)) return;
    db.prepare('DELETE FROM conversations WHERE id=?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Send a message; replies stream back as server-sent events.
  app.post('/api/conversations/:id/messages', requireUser, async (req, res) => {
    const conv = ownConv(req, res); if (!conv) return;
    const content = String(req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Empty message' });
    const pro = req.user.plan === 'pro';
    if (content.length > (pro ? 8000 : 2000)) return res.status(400).json({ error: `Message too long for your plan (${pro ? 8000 : 2000} chars max)` });
    if (!pro && usedToday(req.user.id) >= freeLimit)
      return res.status(402).json({ error: `Free plan limit reached (${freeLimit} messages/day). Upgrade to Pro for unlimited.`, upgrade: true });

    db.prepare('INSERT INTO usage (user_id, day, count) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1').run(req.user.id, today());
    db.prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)').run(conv.id, 'user', content);
    if (conv.title === 'New chat') db.prepare('UPDATE conversations SET title=? WHERE id=?').run(content.slice(0, 40), conv.id);
    const history = db.prepare('SELECT role, content FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT ?').all(conv.id, pro ? 40 : 10).reverse();
    const model = pro ? (env.OPENAI_MODEL_PRO || 'gpt-4o') : (env.OPENAI_MODEL_FREE || 'gpt-4o-mini');

    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.flushHeaders();
    let full = '';
    try {
      const msgs = [{ role: 'system', content: 'You are a helpful assistant.' }, ...history];
      for await (const t of llm({ messages: msgs, model, env })) { full += t; res.write(`data: ${JSON.stringify({ delta: t })}\n\n`); }
      db.prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)').run(conv.id, 'assistant', full);
      res.write(`data: ${JSON.stringify({ done: true, user: me(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)) })}\n\n`);
    } catch (e) {
      res.write(`data: ${JSON.stringify({ error: 'The assistant is unavailable right now.' })}\n\n`);
    }
    res.end();
  });

  app.post('/api/billing/checkout', requireUser, async (req, res) => {
    if (!billing.enabled(env)) return res.json({ demo: true });
    try { res.json({ url: (await billing.createCheckout(env, req.user)).url }); }
    catch (e) { res.status(502).json({ error: e.message }); }
  });
  // Demo upgrade/downgrade only when Stripe is not configured.
  app.post('/api/billing/demo-plan', requireUser, (req, res) => {
    if (billing.enabled(env)) return res.status(403).json({ error: 'Demo plan switching is disabled when Stripe is configured' });
    const plan = req.body?.plan === 'pro' ? 'pro' : 'free';
    db.prepare('UPDATE users SET plan=? WHERE id=?').run(plan, req.user.id);
    res.json({ user: me(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)) });
  });
  return app;
}

if (require.main === module) {
  try { require('process').loadEnvFile?.('.env'); } catch {}
  const port = process.env.PORT || 3000;
  createApp().listen(port, () => console.log(`Listening on http://localhost:${port}`));
}
module.exports = { createApp };
