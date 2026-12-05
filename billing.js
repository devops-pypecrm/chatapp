const crypto = require('crypto');

const enabled = env => !!(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_ID);

async function stripe(env, path, params) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params)
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error?.message || 'Stripe error');
  return j;
}

async function createCheckout(env, user) {
  return stripe(env, 'checkout/sessions', {
    mode: 'subscription',
    'line_items[0][price]': env.STRIPE_PRICE_ID,
    'line_items[0][quantity]': '1',
    client_reference_id: String(user.id),
    customer_email: user.email,
    success_url: `${env.APP_URL}/?upgraded=1`,
    cancel_url: `${env.APP_URL}/`
  });
}

// Stripe-Signature: t=timestamp,v1=hmac(timestamp.payload)
function verifyWebhook(raw, header, secret, toleranceSec = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > toleranceSec) return false;
  const exp = crypto.createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex');
  return exp.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(parts.v1));
}
module.exports = { enabled, createCheckout, verifyWebhook };
