# Build Brief: Language-First Social Voice/Video App (FRND-style)

Give this whole file to Claude (or any coding assistant) as the starting brief. Build an original product. Do not copy FRND branding, names, art or text. Use your own name and visuals (placeholder name: "Baatchit").

## 1. Product summary
A mobile-first social app for India, 18+, where people meet and talk by voice or video, matched by language. It is not a feed. Core loop: open app, tap a room type, get matched or join live, talk, play, send gifts, come back. Revenue: paid virtual gifts, coins, premium features. Creators earn from gifts and can cash out by UPI.

Reference observations (public site only): five formats (Connect Rooms, Celeb Connect, Damsharas, Making Rooms, Radio), 14 languages, gifts redeemable for cash, AI companion, heavy moderation, avatars instead of photos.

## 2. Goals and non-goals
Goals: working MVP in phases, safe by default, low-latency real-time audio/video, simple coin economy.
Non-goals for MVP: web app, photo feeds, DMs between strangers with media, advertising, multi-currency.

## 3. Recommended stack (change if you have reasons, say why)
- Mobile: React Native (Expo) or Flutter. Android first, iOS second.
- Real-time A/V: LiveKit (self-host or cloud) or Agora. Use SFU rooms for group/radio, 1:1 rooms for Connect.
- Backend: Node.js (NestJS/Fastify) or Python (FastAPI). REST + WebSocket.
- DB: PostgreSQL. Cache/queues/matchmaking: Redis. Object storage: S3-compatible.
- Auth: phone OTP (provider such as MSG91/Twilio Verify). 
- Payments: Razorpay (IAP rules apply on iOS/Play: use store billing for coins). Payouts: Razorpay X or Cashfree Payouts to UPI.
- Moderation: AI services for voice/video/text classification, plus an admin web panel.
- Admin panel: React web app.
- Infra: Docker, one repo (monorepo), CI, env-based config. Never hard-code secrets.

## 4. Roles
- User (listener/talker), Host/RJ (creator who hosts Radio, Making and Damshara rooms), Celebrity creator (bookable), Moderator, Admin.

## 5. Onboarding and account
1. Splash, language pick (UI language and "languages I speak", up to 3).
2. Phone number + OTP login. Rate-limit OTP. 
3. Age gate: 18+ self-declaration at signup, DOB stored. Block under-18.
4. Accept Terms, Privacy, Community Guidelines (versioned consent record).
5. Profile: display name, gender (optional), avatar chosen from library (no photo upload in MVP), short bio, interests (food, hobbies, education, music, cricket, etc.), city/state optional.
6. Voice verification: user records a short spoken phrase; server checks it is a live human voice and, if the gender field is set, flags mismatch for review. Unverified users get limited features.
7. Permissions: mic, camera, notifications, with explanation screens.
8. Account: edit profile, change language, blocked list, delete account (30-day grace, full data deletion after), logout.

## 6. Core features (MVP unless marked)

### 6.1 Connect Rooms (1:1 instant match)
- Home tile: "Audio" and "Video" connect.
- Matching: by selected language first, then optional filters (gender preference as premium, region). Queue in Redis, match within ~5 s target, fall back to adjacent language after 15 s with a prompt.
- Call screen: avatars, timer, mute, speaker, flip camera, report, block, skip/next, send gift, end.
- "Guess Me" icebreaker: both users get prompt cards (food, hobbies, education); guess each other's answers, scores shown. 
- In-call games (Phase 2): Cricket, Bottle Shoot, Blazing Blades, Ludo. Use simple original mini-games with turn sync over WebSocket. Ship Ludo and one tap game first.
- Post-call: rate call, add friend, report, gift.
- Free daily minutes or coin cost per call (configurable). Video requires verification.
- Safety: first-minute AI moderation sampling on video frames and audio, instant cut on violation.

### 6.2 Celeb Connect (Phase 2)
- Creator directory with profile, languages, price per minute/per slot, rating.
- Book a scheduled audio/video call; pay with coins; slot calendar; reminders; refund if creator no-shows.
- Creator dashboard: availability, earnings, upcoming calls.
- Call is hard-capped to booked duration with a countdown.

### 6.3 Damsharas (dumb charades, Phase 2)
- 5 players: 2 teams of (actor + guesser) plus an RJ host.
- Flow: lobby, team assignment, host starts, actor sees a word (by category and language), acts on video, guesser guesses by voice, host confirms points, timer per round, scoreboard, rematch.
- Word bank in DB, per-language, admin-editable.

### 6.4 Making Rooms (group discussion, MVP-lite)
- Room of up to ~10 speakers with an RJ host who runs icebreakers.
- Topics/themes per room, language tag, join via lobby list, host controls (mute, kick, pass mic, next icebreaker).
- Audio only in MVP.

### 6.5 Radio (live audio, MVP)
- Host starts a live room with title, language, category. Up to 6 speakers on air, unlimited listeners (SFU with listener fan-out; use HLS/low-latency relay if listener count is large).
- Listeners: join, live text chat, hearts/reactions, request to speak (waitlist queue, host approves), send gifts to host.
- Host tools: invite speaker, mute/remove, pin message, end room, view live gift ticker.
- Room discovery: Live now list by language, trending, followed hosts.
- Post-room summary for host: duration, peak listeners, gifts earned.

### 6.6 Text chat
- 1:1 chat only between friends or after a call. Text and emoji, no media in MVP. Message request for non-friends. Typing indicator, read state, block/report per message. Profanity and spam filter on server.

### 6.7 Friends and social graph
- Add friend after a call, follow hosts/creators, friends list, online status, invite to a room, block list.

### 6.8 Virtual gifts and coins economy
- Coins bought via in-app purchase packs (e.g. 50/200/500/1000, configurable).
- Gift catalogue with animated assets (Lottie), price in coins, tiers.
- Sending gifts: in calls, radio, rooms, profile. Animated overlay, combo counter.
- Creator earnings: each gift converts to "diamonds" (creator currency) at a configurable ratio, platform takes a configurable cut.
- Cash redemption: creator requests withdrawal to UPI. Minimum INR 100. Requires KYC (PAN + name match, verified by KYC provider) before first payout. Payout status: pending, processing, paid, failed. Ledger is double-entry, immutable, auditable.
- TDS/tax fields and invoice export stored for compliance review (legal check needed).
- Anti-fraud: velocity limits, self-gifting detection, device fingerprint, chargeback handling.

### 6.9 AI companion (Phase 3)
- Chat (text, later voice) with a persona in the user's language. Clearly labelled as AI. Safety filters, no romantic/sexual roleplay, crisis-response message, daily free limit then coins. Pluggable LLM provider via env key.

### 6.10 Premium (Phase 3)
- Subscription: gender/region filters, profile badge, more free minutes, ad-free, special gifts. Handle via store billing.

### 6.11 Notifications
- Push: friend online, scheduled Celeb call reminder, host went live (followed), gift received, payout status. Per-type toggles.

### 6.12 Settings
- Language, notifications, privacy (who can message, show online), blocked users, verification status, coins and wallet, payout and KYC, help and support, report a problem, Terms, Privacy, Community Guidelines, delete account, app version.

## 7. Safety and moderation (non-negotiable)
Eight layers to implement:
1. 18+ gate and age policy, repeat violation bans.
2. Voice verification at onboarding.
3. Avatars instead of photos by default.
4. Real-time AI moderation: audio (toxicity, sexual content, abuse), video frame sampling (nudity), text filter. Auto-warn, auto-cut, auto-suspend by severity.
5. Human moderators 24/7: admin queue of flagged sessions, user reports, one-click actions (warn, mute, suspend, ban, escalate).
6. In-app reporting from every screen with reason, evidence snippet (short rolling audio/video clip kept ~7 days for reported sessions only, disclosed in privacy policy).
7. Block and mute, never matched again after block.
8. Community Guidelines page, strike system, appeals form.
Also: Trust and safety dashboard, audit log for every moderator action, rate limits, device and number bans, legal takedown workflow, grievance officer contact (Indian IT Rules).

## 8. Languages
Hindi, Telugu, Tamil, Punjabi, Odia, Bengali, Marathi, Malayalam, Gujarati, Bhojpuri, Rajasthani, Haryanvi, Kannada, Assamese (14). MVP UI: English + Hindi + Malayalam, all strings in i18n files so others can be added. Matching and room tags use the full list.

## 9. Screens list
Splash; Language select; Login (phone); OTP; Age/consent; Profile setup; Avatar picker; Voice verification; Permissions; Home (tabs: Connect, Rooms/Radio, Celeb, Chats, Profile); Connect lobby; Matching; Audio call; Video call; Guess Me; Game screens; Radio list; Radio room (listener); Radio room (host); Making room; Damshara lobby and game; Celeb list; Celeb profile; Booking; Chat list; Chat thread; Friends; Public profile; My profile; Wallet; Buy coins; Gift sheet; Earnings and withdraw; KYC; Notifications; Settings; Report sheet; Block list; Help; Legal pages; Admin web: login, dashboard, reports queue, live monitor, user search, gift catalogue, word bank, payouts, KYC review, content/legal editor.

## 10. Data model (starting point)
users, profiles, user_languages, interests, verifications, consents, devices, sessions, friendships, blocks, follows, rooms (type: connect|making|radio|damshara), room_participants, calls, matches, messages, conversations, gifts, gift_transactions, wallets, ledger_entries, coin_packs, purchases, creators, creator_slots, bookings, payouts, kyc_records, reports, moderation_actions, strikes, bans, word_bank, notifications, ai_chats.

## 11. API outline
Auth: POST /auth/otp, /auth/verify, /auth/refresh. Users: GET/PATCH /me, /users/:id. Matching: WS /match (join, leave, matched). Rooms: POST /rooms, GET /rooms?type&lang, POST /rooms/:id/join, /speak-request, /approve. Token endpoint for A/V provider. Gifts: GET /gifts, POST /gifts/send. Wallet: GET /wallet, POST /purchases/verify. Payouts: POST /payouts, GET /payouts. Bookings: GET /creators, POST /bookings. Chat: WS + REST history. Reports: POST /reports. Admin: /admin/* with RBAC.

## 12. Non-functional
- Latency: audio round trip under 300 ms target. Match under 5 s median.
- Scale target for MVP: 5k concurrent users; design for horizontal scaling.
- Privacy: DPDP Act 2023 compliance, data minimisation, consent logs, deletion on request, encrypted at rest and in transit, no raw secrets in repo.
- Observability: structured logs, metrics, crash reporting, call-quality stats.
- Accessibility: readable text sizes, captions for key prompts.
- Low-end Android support, data-saver mode, handle network switches and reconnect.

## 13. Phases
- Phase 0: repo, CI, auth, profile, i18n, design system.
- Phase 1 (MVP): onboarding with voice check, Connect audio, friends, text chat, Radio, gifts and coins (test mode), reporting, admin moderation panel.
- Phase 2: Connect video, Making Rooms, games (Ludo + 1), Celeb Connect, payouts with KYC, push polish.
- Phase 3: Damsharas, AI companion, premium, more languages and games, analytics.

## 14. Acceptance criteria for Phase 1
- New user can sign up by OTP, pass 18+ gate, set avatar and languages.
- Two test devices get matched by language and talk with working mute/end/report.
- Host can go live on Radio, listeners hear and chat, a speaker request is approved, gifts show animation and credit the host ledger.
- Reported user appears in admin queue and a moderator can suspend them; suspended user is blocked at login.
- Ledger balances reconcile after a test run of purchases, gifts and withdrawals (test mode).
- Automated tests for auth, matching, ledger, moderation actions.

## 15. How Claude should work
1. Start by restating assumptions and asking up to five blocking questions only if essential. Otherwise pick sensible defaults and list them.
2. Produce the architecture doc and repo layout first, then build Phase 0, then Phase 1 in small commits with tests.
3. Use test/sandbox keys for payments, KYC, OTP and moderation providers, read from environment variables, with a mock mode so the app runs without keys.
4. Keep a README with run steps and a TODO list of what needs real credentials or legal review.

## 16. Open items needing the owner
App name and brand, target launch states, A/V provider choice, payment/KYC providers, budget for moderation, legal review (IT Rules, DPDP, gifting-for-cash and TDS rules, app store policies on cash-out and live streaming), hosting region (India).

Source of reference features: public pages https://frnd.app/ , https://frnd.app/about , https://frnd.app/safety . Sections on games, economy values, moderation tooling and data model are proposals, not facts about FRND.
