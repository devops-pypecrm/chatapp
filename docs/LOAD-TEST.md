# Load test results (Baatchit backend)
Run: `ulimit -n 4096; RL_OTP_IP=1000000 RL_VERIFY_IP=1000000 RL_USER=1000000 PORT=3111 node src/server.js` then `USERS=1000 DURATION=30 BASE=http://localhost:3111 PHONE_BASE=9100000000 node load/load.js`.
Env: 1 CPU shared by server and load client, 2 GB RAM, Node 22. Rate limits are relaxed for the test because all virtual users share one IP.

| Run | Users / open ws | rps | p95 | p99 | event loop lag peak | RSS peak | unexpected errors |
|---|---|---|---|---|---|---|---|
| Before fixes | 1000 / 1000 | 406 | 3.7 s | 20 s | 710 ms | 104 MB | 1717 (500s, timeouts) |
| After fixes | 1000 / 1000 | 672 | 84 ms | 138 ms | 30 ms | 103 MB | 0 |
| After, with DATA_FILE persistence | 1000 / 1000 | 678 | 83 ms | 136 ms | 39 ms | 119 MB | 0 |
| After, 2000 users, persistence | 2000 / 2000 | 967 | 837 ms | 11 s | 370 ms | 144 MB | 0 |

Expected non-failures: daily claim 400 (already claimed), gift 402 (no coins).
Limits: single Node process, in-memory data, JSON snapshot cost grows with data (use PostgreSQL + Redis), rate limiter and ws registry are per process (Redis + sticky sessions or pub/sub to scale out). Real LiveKit and 2Factor were not load tested.
