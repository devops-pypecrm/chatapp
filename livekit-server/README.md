# Self-hosted LiveKit on AWS (Baatchit)

Runs your own LiveKit media server so voice and video (1:1 calls, Making Rooms, Radio, Dumb Charades) do not depend on LiveKit Cloud. The Baatchit backend only mints access tokens (`POST /api/rtc/token`); media flows between phones and this server.

Not tested here: this sandbox has no Docker or AWS, so the files follow the official LiveKit docs (ports: https://docs.livekit.io/home/self-hosting/ports-firewall/) but you should run the smoke test below after deploying.

## What is in this folder
| File | Purpose |
|---|---|
| `livekit.yaml` | LiveKit config template (ports, Redis, TURN). Secrets are filled in at deploy time. |
| `docker-compose.yaml` | livekit-server, Redis, Caddy (automatic HTTPS), all on host networking |
| `Caddyfile` | HTTPS for the signalling WebSocket on 443, proxied to 7880 |
| `.env.example` | Variables to set (domain, public IP, keys). Real `.env` is git-ignored. |
| `generate-keys.sh` | Creates a random API key and secret in `.env` |
| `render-config.sh` | Renders `livekit.rendered.yaml` and runs `docker compose up -d` |

Egress and ingress are not needed (no recording or RTMP), so they are not deployed.

## 1. EC2 instance
- Region: pick the one closest to users (ap-south-1 Mumbai for India).
- OS: Ubuntu 24.04 LTS, 30 GB gp3 disk, with an **Elastic IP** attached.
- Size (rough guide from audio/video SFU load, measure with `lk load-test` before launch):
  - Start: `c6i.xlarge` (4 vCPU, 8 GB) handles a few hundred concurrent audio participants in small rooms.
  - ~1000 concurrent users, mostly 1:1 audio and 3-person rooms: `c6i.2xlarge` (8 vCPU) or two `c6i.xlarge` behind the scaling setup below.
  - Video is the heavy part. Network-optimized (`c6in`) types help when video dominates.
  - Avoid burstable `t3`/`t4g` for production: CPU credits run out under sustained media load.
- Install Docker: `curl -fsSL https://get.docker.com | sh`, then `sudo apt install -y gettext-base` (for `envsubst`).

## 2. DNS
- `livekit.example.com` A record to the Elastic IP (signalling, `wss://`).
- `turn.example.com` A record to the same IP (TURN).

## 3. Security group (inbound)
| Port | Protocol | Source | Why |
|---|---|---|---|
| 80 | TCP | 0.0.0.0/0 | Caddy certificate issuance and redirect |
| 443 | TCP | 0.0.0.0/0 | HTTPS / secure WebSocket signalling |
| 7881 | TCP | 0.0.0.0/0 | WebRTC over TCP fallback |
| 50000-60000 | UDP | 0.0.0.0/0 | WebRTC media (two ports per participant) |
| 3478 | UDP | 0.0.0.0/0 | TURN/UDP and STUN |
| 22 | TCP | your IP only | SSH (or use SSM Session Manager and leave closed) |

Port 7880 stays closed to the internet (Caddy reaches it on localhost). Redis listens on 127.0.0.1 only. Alternative that needs fewer ports: set `rtc.udp_port: 7882` in `livekit.yaml` (remove the port range lines) and open UDP 7882 only. Outbound: allow all.

## 4. Deploy
```bash
git clone <your repo> && cd <repo>/livekit-server
cp .env.example .env && nano .env      # set LIVEKIT_DOMAIN, TURN_DOMAIN, PUBLIC_IP
./generate-keys.sh                      # fills LIVEKIT_API_KEY / LIVEKIT_API_SECRET
./render-config.sh                      # renders config and starts the stack
docker compose ps && docker compose logs -f livekit
```

## 5. Point the backend at it
Set these env vars on the backend (ECS task, EC2 service, or `.env`), using the key and secret from `livekit-server/.env`:
```
LIVEKIT_URL=wss://livekit.example.com
LIVEKIT_API_KEY=<same as livekit-server/.env>
LIVEKIT_API_SECRET=<same as livekit-server/.env>
```
Restart the backend. `GET /api/config` then reports `media: true`, and `/api/rtc/token` returns real tokens. The Flutter app needs no change: it connects to the URL in the token response. Keep the secret in AWS Secrets Manager or SSM Parameter Store, not in git.

## 6. TURN/TLS (optional, for strict corporate or mobile-carrier firewalls)
Most users connect over UDP or TCP 7881. For networks that only allow 443, LiveKit docs say TURN/TLS must be on 443 when there is no load balancer, but Caddy already uses 443 on this host. Options: (a) skip it, (b) put TURN on a second Elastic IP/instance, or (c) front it with a Network Load Balancer (TCP passthrough 443 to the instance port `tls_port`). To enable: get a certificate for `TURN_DOMAIN` (Let's Encrypt via certbot), save as `certs/turn.crt` and `certs/turn.key`, uncomment the `tls_port`, `cert_file`, `key_file` lines in `livekit.yaml`, open that TCP port, rerun `./render-config.sh`.

## 7. Health check and smoke test
- Health: `curl -i https://livekit.example.com/` returns HTTP 200 `OK` from LiveKit. Use this as the ALB/Route 53 health check target and a CloudWatch alarm.
- Process: `docker compose ps` shows livekit, redis and caddy as running.
- End-to-end: install the LiveKit CLI (`lk`), then `lk room join --url wss://livekit.example.com --api-key $KEY --api-secret $SECRET --identity test test-room` from one machine and another. Or start a call from two phones on the Baatchit app.
- Load test: `lk load-test --url wss://livekit.example.com --api-key $KEY --api-secret $SECRET --room load --audio-publishers 20 --subscribers 50`, and watch CPU with `docker stats`.

## 8. Scaling notes
- One node is a single point of failure. For HA run 2+ nodes, each with its own public IP, sharing one **ElastiCache Redis** (set `redis.address` to the ElastiCache endpoint, use TLS and a private subnet). LiveKit nodes then route rooms between themselves.
- Put the signalling port (7880) behind an ALB with HTTPS (acm cert) and health check on `/`; WebRTC media ports (UDP, 7881) must go directly to each node (an NLB with UDP listeners or per-node Elastic IPs), not through the ALB.
- Set `--node-ip` per node to its own public IP.
- Scale on CPU (target about 60%) and on bandwidth. The usual first limit is CPU for video and instance network bandwidth for many subscribers.
- Cost note: AWS data transfer out is billed per GB. Audio is small (about 30 to 50 kbps per stream), video is large, so video is where bandwidth cost grows.
- Keep LiveKit upgrades rolling: drain a node (stop sending it new rooms by removing it from the ALB), upgrade, re-add.
- Back to LiveKit Cloud at any time by changing only the three env vars above.
