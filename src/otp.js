// OTP provider. If TWOFACTOR_API_KEY is set: real SMS via 2Factor.in (India). Otherwise MOCK (fixed code).
const C = require('./config');
const KEY = () => process.env.TWOFACTOR_API_KEY;
const sessions = new Map(); // phone -> 2Factor session id (use Redis in production)
const lastSent = new Map();
const real = () => !!KEY();
// Phone login is available with a real SMS key, or with the mock code outside production. In production without a key it is switched off (Google login only).
const enabled = () => real() || process.env.NODE_ENV !== 'production';
async function send(phone) {
  if (!enabled()) throw Object.assign(new Error('phone login is disabled'), { code: 404 });
  const last = lastSent.get(phone) || 0;
  if (Date.now() - last < 30000) throw Object.assign(new Error('wait 30s before requesting another OTP'), { code: 429 });
  lastSent.set(phone, Date.now());
  if (!real()) return { mock: true };
  const p = phone.replace(/[^\d]/g, '').replace(/^(\d{10})$/, '91$1');
  const r = await fetch(`https://2factor.in/API/V1/${KEY()}/SMS/+${p}/AUTOGEN`); const j = await r.json();
  if (j.Status !== 'Success') throw Object.assign(new Error('could not send OTP'), { code: 502 });
  sessions.set(phone, j.Details); return { mock: false };
}
async function verify(phone, otp) {
  if (!enabled()) return false;
  if (!real()) return otp === C.DEMO_OTP;
  const sid = sessions.get(phone); if (!sid) return false;
  const r = await fetch(`https://2factor.in/API/V1/${KEY()}/SMS/VERIFY/${sid}/${encodeURIComponent(otp)}`); const j = await r.json();
  const okk = j.Status === 'Success' && /matched/i.test(j.Details); if (okk) sessions.delete(phone); return okk;
}
module.exports = { send, verify, real, enabled };
