const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { createApp } = require('../server');
const { open } = require('../db');

async function start(extra = {}) {
  const env = { JWT_SECRET: 't', FREE_DAILY_MESSAGES: '2', STRIPE_WEBHOOK_SECRET: 'whsec', ...extra,
    __llm: async function* () { yield 'hi '; yield 'there'; } };
  const app = createApp(env, open(':memory:'));
  const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (p, o = {}, tok) => fetch(base + p, { ...o, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(o.headers || {}) } });
  return { server, call };
}

test('signup, chat streaming, free limit, upgrade, webhook', async () => {
  const { server, call } = await start();
  try {
    assert.strictEqual((await call('/me')).status, 401);
    const s = await (await call('/signup', { method: 'POST', body: JSON.stringify({ email: 'a@b.co', password: 'password1' }) })).json();
    const tok = s.token;
    assert.strictEqual((await call('/login', { method: 'POST', body: JSON.stringify({ email: 'a@b.co', password: 'nope' }) })).status, 401);
    const c = await (await call('/conversations', { method: 'POST' }, tok)).json();
    const send = () => call(`/conversations/${c.id}/messages`, { method: 'POST', body: JSON.stringify({ content: 'hello' }) }, tok);
    const r1 = await send(); assert.match(await r1.text(), /hi /);
    await (await send()).text();
    const r3 = await send(); assert.strictEqual(r3.status, 402);
    const msgs = await (await call(`/conversations/${c.id}/messages`, {}, tok)).json();
    assert.strictEqual(msgs.length, 4);
    // demo upgrade -> unlimited
    await call('/billing/demo-plan', { method: 'POST', body: JSON.stringify({ plan: 'pro' }) }, tok);
    assert.strictEqual((await send()).status, 200);
    // webhook with bad and good signature
    const body = JSON.stringify({ type: 'customer.subscription.deleted', data: { object: { customer: 'cus_x' } } });
    assert.strictEqual((await call('/billing/webhook', { method: 'POST', body, headers: { 'stripe-signature': 't=1,v1=bad' } })).status, 400);
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', 'whsec').update(`${t}.${body}`).digest('hex');
    assert.strictEqual((await call('/billing/webhook', { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${sig}` } })).status, 200);
  } finally { server.close(); }
});

test('conversations are private per user', async () => {
  const { server, call } = await start();
  try {
    const mk = async e => (await (await call('/signup', { method: 'POST', body: JSON.stringify({ email: e, password: 'password1' }) })).json()).token;
    const a = await mk('a@b.co'), b = await mk('c@d.co');
    const c = await (await call('/conversations', { method: 'POST' }, a)).json();
    assert.strictEqual((await call(`/conversations/${c.id}/messages`, {}, b)).status, 404);
  } finally { server.close(); }
});
