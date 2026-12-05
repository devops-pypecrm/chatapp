# Baatchit

Hindi/regional voice-and-chat social app (FRND-style layout, original name and artwork). Node backend, Flutter mobile app, self-hosted LiveKit for audio/video, Postgres (AWS RDS) for storage.

| Folder | What it is |
|---|---|
| `src/` | Node/Express API and WebSocket server (auth, host mode, calls, chat billing, Making Rooms, gifts, payouts, admin) |
| `public/` | Web admin panel (moderation, reports, payouts, RJ applications) |
| `mobile/` | Flutter app (Android/iOS/web) |
| `livekit-server/` | Docker Compose setup to self-host LiveKit on AWS EC2 |
| `migrations/` | Postgres schema |
| `docs/` | SPEC.md, ARCHITECTURE.md, DEPLOY-AWS.md, LOAD-TEST.md, TEST-MATRIX.md |
| `test/`, `load/` | Backend tests (76) and load test script |

## How money works
- Making Rooms (RJ + one boy + one girl, 5 minutes) are free.
- Any user can switch on host mode. Whoever joins a host's 1:1 audio or video room pays coins (audio 30/min, video 90/min). Chat with a host is free until the host replies, then the joiner pays 10 coins per 4 messages.
- The host earns `HOST_SHARE_PCT` (default 20) of what the joiner paid, as diamonds (1 diamond = INR 0.10), withdrawable after KYC and UPI.

## Quick start
```
npm install && npm start      # http://localhost:3000, in-memory data
npm test                      # 76 backend tests
cd mobile && flutter pub get && flutter run --dart-define=API=http://10.0.2.2:3000
```
Demo login with no keys: any +91 number, DOB 18+, OTP 123456 (the first account becomes admin). Mock OTP and mock coin purchases are refused when `NODE_ENV=production`.

Production: see docs/DEPLOY-AWS.md and livekit-server/README.md. Original product, not affiliated with FRND.

---

## Real services (env keys; mock fallback when unset)
Copy .env.example, export the vars, then `npm start`.
- TWOFACTOR_API_KEY: real SMS OTP via 2Factor.in (India). Unset = mock OTP 123456.
- LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET: real audio/video via LiveKit Cloud. Unset = stub screens.
Production: set NODE_ENV=production and never leave the OTP keys unset (mock OTP lets anyone in).

## Flutter mobile app (mobile/)
Packages: flutter_riverpod, go_router, dio, flutter_secure_storage, livekit_client, web_socket_channel, share_plus, intl.
Run backend (`npm start`), then: `cd mobile && flutter pub get && flutter run --dart-define=API=http://10.0.2.2:3000` (Android emulator; use your LAN IP on a real phone).
Web preview: `flutter run -d chrome --dart-define=API=http://localhost:3000`. Checks: `flutter analyze`, `flutter test`.
Admin moderation panel is still the old web page at /, only for admin accounts (Me tab there).
