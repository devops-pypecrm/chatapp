# ChatApp

A ChatGPT-like web app: accounts, saved conversations, streaming replies, a Free plan and a Pro plan.

## Features
- Sign up / log in (scrypt password hashes, signed tokens)
- Streaming chat over server-sent events, history saved in SQLite
- Works with any OpenAI-compatible API. With no key set it runs in demo mode.
- Free plan: 15 messages/day (configurable), 10-message context, shorter messages, smaller model
- Pro plan: unlimited messages, 40-message context, larger model
- Stripe subscription checkout plus signed webhook (upgrade on payment, downgrade on cancel). With no Stripe keys, the Upgrade button switches plans in demo mode.

## Run
Needs Node 22.5+.

    npm install
    cp .env.example .env   # fill in values
    npm start              # http://localhost:3000
    npm test

## Stripe (test mode first)
1. Create a recurring Price in the Stripe dashboard (test mode). Put its id in STRIPE_PRICE_ID and your test secret key in STRIPE_SECRET_KEY.
2. Add a webhook endpoint at `APP_URL/api/billing/webhook` for `checkout.session.completed` and `customer.subscription.deleted`. Put the signing secret in STRIPE_WEBHOOK_SECRET.
3. Local testing: `stripe listen --forward-to localhost:3000/api/billing/webhook`.

## Before going live
- Set a long random JWT_SECRET and serve over HTTPS.
- Add rate limiting on auth routes and email verification.
- Switch to live Stripe keys only after a test-mode purchase works end to end.

## Layout
`server.js` routes and plan limits, `llm.js` model streaming, `billing.js` Stripe, `auth.js` passwords and tokens, `db.js` schema, `public/` the web UI, `test/` API tests.
