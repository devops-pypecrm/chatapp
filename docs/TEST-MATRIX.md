# Test matrix

Run: `npm test` (backend, 76 tests, about 25s) and `cd mobile && flutter test` (5 widget tests). Load: `BASE=... USERS=1000 DURATION=40 node load/load.js`.

| Type | Where | Result |
|---|---|---|
| API unit/contract | test/api.test.js, profile, making | pass |
| Use-case / end-to-end journeys (signup, OTP, under-18, daily coins, host toggle, join, billed call, host earnings, KYC, UPI payout, gifts, block, report, suspend, host chat stream, 5 making dates, RJ apply and approve) | test/e2e.test.js | 8/8 pass |
| Billing rules (joiner pays, host share, never double charge, share cap) | test/billing.test.js | pass |
| Race / money integrity (50 parallel gifts, parallel payouts, parallel daily claim, double refund, simultaneous joiners, conservation) | test/race.test.js | 6/6 pass |
| Security (auth bypass on 18 routes x 7 bad tokens, admin escalation, mass assignment, privacy leaks, spoofing, WS abuse, upload abuse, rate limits, prototype pollution, prod mock-purchase) | test/security.test.js | 11/11 pass |
| Fuzz (3000 random REST requests, 5000 random WS frames) | test/fuzz.test.js | 2/2 pass, 0 5xx |
| WS reconnect storm, spike (600 signups in one burst), dropped calls, matchmaking churn (200 users) | test/storm.test.js | 5/5 pass |
| Postgres layer (pg-mem) | test/pg.test.js | pass |
| Flutter widget tests (Making Rooms list, host earnings card on/off, RJ apply, Avatar) | mobile/test | 5/5 pass |
| Load, 1000 users + 1000 websockets, host/join/making paths, 40s | load/load.js | 752 rps, p95 47ms, p99 84ms, event-loop lag peak 10ms, RSS 64 to 106MB, 0 unexpected errors |
| Soak, same load, 85s | load/load.js | 739 rps, p95 29ms, p99 59ms, RSS 100, 106, 109, 112MB at 20/40/60/80s (about +4MB per 20s, ledger and messages are append-only in memory), lag peak 12ms |

Not covered: a multi-hour soak, real Postgres/RDS load, LiveKit media, S3, real OTP SMS, Flutter on a device, load generator shares the one CPU with the server so numbers are conservative.

## Bugs found and fixed by this suite
1. HIGH: admin could mark a payout failed repeatedly, refunding diamonds every time. A paid payout could also be flipped to failed and refunded. Only pending payouts can be decided now.
2. HIGH: /purchases/mock gave free coins in production. Disabled unless ALLOW_MOCK_PURCHASE=1.
3. HIGH: one oversize WebSocket frame (over 16KB) raised an unhandled error and crashed the whole server. Socket error handler added.
4. MEDIUM: ids like `__proto__` resolved to inherited objects in lookups (gift to `__proto__` returned 200). All id maps are prototype-free now.
5. LOW: Making Rooms card grid overflowed by 1px at larger fonts. Row height raised to 284.
