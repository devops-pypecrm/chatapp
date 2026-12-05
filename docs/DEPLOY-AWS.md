# Deploying Baatchit on AWS (RDS PostgreSQL)

## Architecture
```
Flutter app --HTTPS/WSS--> ALB --> backend (ECS Fargate or EC2, 1 task) --> RDS PostgreSQL
                         \--WSS/UDP--> self-hosted LiveKit (see ../livekit-server)
Profile photos: local disk now, S3 when S3_BUCKET is set.
```
Run exactly **one** backend task for now. The server keeps its working set in memory and writes through to Postgres (about every 1 s, and on shutdown). Two tasks would each hold their own copy and overwrite each other. Matchmaking queue, online set, rate limits and websockets are also per process. To scale beyond one task: move hot reads and writes to direct SQL (the schema supports it), and use Redis for the rate limiter, matchmaking queue, and websocket fan-out (pub/sub). That work is not done yet. One Node process handled 1000 users with 1000 live websockets in the load test (docs/LOAD-TEST.md).

## 1. RDS PostgreSQL
1. RDS, Create database: PostgreSQL 16, template Production (or Dev/Test to start), `db.t4g.medium` is enough for the first thousands of users, 50 GB gp3, storage autoscaling on.
2. Same VPC as the backend, **private subnets**, Public access: No. Multi-AZ on for production. Automated backups 7 days or more.
3. Security group for the DB: inbound TCP 5432 from the backend's security group only.
4. Credentials: let RDS manage the master password in Secrets Manager, or create an app user: `CREATE USER baatchit WITH PASSWORD '...'; CREATE DATABASE baatchit OWNER baatchit;`
5. Encryption at rest on. In the app set `PGSSL=require` and `PGSSLROOTCERT` to the RDS CA bundle (https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem).
6. `DATABASE_URL=postgres://baatchit:<password>@<endpoint>:5432/baatchit`. URL-encode special characters in the password.
7. Connections: `PG_POOL_MAX=10` for one task.

Migrations are plain SQL in `migrations/` (applied in order, tracked in `schema_migrations`). The container runs `node src/migrate.js` before starting; you can also run `npm run migrate`. Add new changes as `002_name.sql`, never edit an applied file.

## 2. Build and run the backend
```bash
docker build -t baatchit-api .
docker run --env-file .env -p 3000:3000 baatchit-api
```
Push the image to ECR and run it on ECS Fargate (1 task, 0.5 vCPU / 1 GB to start, set the desired count to 1) with env vars from `.env.example`. Put secrets (`DATABASE_URL`, `TWOFACTOR_API_KEY`, `LIVEKIT_API_SECRET`) in Secrets Manager and reference them in the task definition.

## 3. Load balancer
- ALB, HTTPS listener 443 with an ACM certificate, forward to the backend target group (port 3000).
- WebSockets work through an ALB on the same listener (`/ws`). Raise the idle timeout to 3600 s.
- Health check: `GET /healthz` (HTTP 200). It returns 503 when Postgres is unreachable, so the load balancer will mark the task unhealthy. Response fields: `db`, `rssMB`, `lagMs`, `ws`, `uptimeSec`.
- `TRUST_PROXY=1` so rate limits use the client IP from `X-Forwarded-For`.

## 4. Environment variables
See `.env.example` (every variable has a comment). Required in production: `DATABASE_URL`, `TWOFACTOR_API_KEY` (the server refuses to start without it), `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. Set `NODE_ENV=production` so demo personas and demo Making Rooms are hidden and the mock OTP is disabled.

## 5. Photos on S3
Create a private bucket, put CloudFront in front of it (or allow public read on the `avatars/` prefix only), then set `S3_BUCKET`, `AWS_REGION` and optionally `S3_PUBLIC_BASE`. Run `npm i @aws-sdk/client-s3` and give the task role `s3:PutObject` and `s3:DeleteObject` on `arn:aws:s3:::BUCKET/avatars/*`. Without S3, photos go to `UPLOAD_DIR`, which must be a persistent volume (EFS) or they vanish on redeploy. The S3 code path has not been run here.

## 6. Operations
- Backups: RDS automated backups plus a snapshot before each release.
- Restore check: `pg_dump` works on the schema in `migrations/`. Coin balances are the sum of the `ledger` table, so the ledger is the table to protect.
- Graceful deploys: the server writes pending changes on SIGTERM (ECS sends it before stopping), but a hard kill can lose up to `SAVE_INTERVAL_MS` of changes. Use rolling deploys with one task by stopping the old task first (min healthy 0) to avoid two writers.
- Monitoring: CloudWatch alarms on ALB 5xx, unhealthy host count, RDS CPU and free storage, and `lagMs` from `/healthz`.
- Cost to expect: one small RDS instance, one Fargate task, one ALB, plus the LiveKit EC2 instance and its bandwidth.

## Known limits
- Single writer process (see the top).
- `db.messages` and the ledger are loaded fully into memory at boot. Fine for hundreds of thousands of rows; plan the direct-SQL move before millions.
- Auth tokens do not expire yet. Add an expiry and rotation before launch.
- Tested against an in-memory Postgres emulator (pg-mem) here, not a real RDS instance. Run the app once against a real database and check `GET /healthz` shows `"db":"ok"` after a few signups.
