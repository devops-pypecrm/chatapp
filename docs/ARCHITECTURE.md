# Architecture (working skeleton)
Single Node service (Express + ws) serving a REST API (/api), a WebSocket (/ws) and a vanilla-JS SPA (public/). One data layer (src/store.js, in-memory + optional JSON file via DATA_FILE).

Modules: app.js (all REST routes), ws.js (matchmaking queue, WebRTC signaling relay, friend DMs), ledger.js (append-only coins/diamonds ledger), moderation.js (keyword filter + strikes), config.js (languages, packs, gifts, economy constants), ai.js (companion).

## Real vs stubbed
REAL (working, tested): phone-OTP flow, 18+ gate, consent record, profile/languages, friends/blocks, language matchmaking over WS (block-aware, video needs verification), call signaling relay, friend-only DMs, Radio/Making/Damshara rooms (host controls, speaker limit, speak-request queue, chat, icebreakers, end summary), Damshara turn/score logic, gift economy with ledger (platform cut, diamonds), KYC-gated UPI payout requests with minimum, creator booking with refund, reports, admin queue, strikes/suspension, audit log, account deletion with grace flag.
STUBBED (marked MOCK in code): SMS OTP (fixed 123456), voice verification, actual audio/video media (use LiveKit/Agora; signaling hooks exist), payments (mock coin purchase), KYC check, payout transfer, AI moderation of audio/video, AI companion LLM, push notifications, games Cricket/Bottle Shoot/Blazing Blades/Ludo, evidence clip storage.

## Swap plan
store.js -> PostgreSQL + Redis (matching queue). Rooms -> LiveKit rooms (token endpoint). Payments -> Razorpay/Play Billing. SPA -> React Native / Flutter using the same API. See SPEC.md for phases.
