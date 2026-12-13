# API host

The API must run as a long-lived process. It serves HTTP, runs the sync worker, polls GitHub, and schedules exports. Use a container host or a VPS.

## Build the image

The Dockerfile expects the repository root as the build context:

```bash
docker build -f apps/api/Dockerfile -t portfolio-api .
docker run --rm -p 4000:4000 --env-file .env portfolio-api
```

The image installs `git`, builds `packages/shared` and `apps/api`, and starts `node apps/api/dist/index.js`.

## Health check

```http
GET /health
```

The response is `{ "ok": true }`.

Use this path for the platform health check. Do not use `/api/...` routes. They may require authentication.

## Render

1. Open **New > Web Service > Build and deploy from a Git repository**.
2. Language: **Docker**.
3. Dockerfile path: `apps/api/Dockerfile`.
4. Docker build context: repository root (`.`).
5. Health check path: `/health`.
6. Add every API variable from [Configuration](../getting-started/configuration.md).
7. Deploy.

Notes:

- The free tier sleeps after inactivity. Webhooks may be missed while the instance sleeps. The startup pass and the six-hour poller recover state.
- Keep **one instance**. Multiple replicas duplicate the in-memory queue and the export scheduler.
- Set `WEB_BASE_URL` to the public web origin so revalidation works.

## Fly.io

```toml
# fly.toml
app = "portfolio-api"
primary_region = "fra"

[build]
  dockerfile = "apps/api/Dockerfile"

[http_service]
  internal_port = 4000
  force_https = true
  auto_stop_machines = "stop"
  auto_start_machines = true
  min_machines_running = 0

[[http_service.checks]]
  grace_period = "10s"
  interval = "30s"
  method = "GET"
  path = "/health"
  timeout = "5s"
```

```bash
fly launch --no-deploy
fly secrets set DATABASE_URL=... SESSION_SECRET=... # etc.
fly deploy
```

Do not scale beyond one machine. Use a volume only if you want local export copies. The app does not require persistent disk.

## Koyeb and Railway

- Create a Docker service from the repository.
- Dockerfile: `apps/api/Dockerfile`.
- Port: `4000`.
- Health path: `/health`.
- Add the environment variables as secrets.
- Set the instance count to `1`.

## VPS with Docker Compose

```yaml
services:
  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    restart: unless-stopped
    env_file: .env
    ports:
      - "127.0.0.1:4000:4000"
```

Put Caddy, Nginx, or Traefik in front for TLS:

```caddyfile
api.example.com {
  reverse_proxy 127.0.0.1:4000
}
```

Then set `RP_ORIGIN` to the **web** origin and `RP_ID` to the web hostname.

## Environment checklist

| Variable | Why |
| --- | --- |
| `DATABASE_URL` | Required at startup |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` | Sync and webhooks |
| `BOOTSTRAP_SETUP_TOKEN` | First passkey registration |
| `RP_ID`, `RP_ORIGIN`, `SESSION_SECRET` | WebAuthn and sessions |
| `S3_*`, `PUBLIC_MEDIA_BASE_URL` | Storage |
| `WEB_BASE_URL`, `REVALIDATE_SECRET` | Publishing |
| `AGE_RECIPIENT`, `B2_*` | Optional offsite export |
| `RESEND_API_KEY`, `ALERT_EMAIL_TO` | Optional failure alerts |

## Deploy order

1. Run migrations from a one-off job or your machine against the production database.
2. Deploy the API.
3. Verify `/health`.
4. Deploy the web app.
5. Open the admin console and complete setup.

Migrations can also run in the container:

```bash
docker run --rm --env-file .env portfolio-api \
  node --experimental-strip-types apps/api/src/cli/apply-migrations.ts
```

If that is difficult, run `npm run db:migrate --workspace=apps/api` locally with the production `DATABASE_URL`.

## Operations

- Logs: platform log stream. Look for the `[poller]`, `[sync]`, and `[export]` prefixes.
- Restart: safe. The queue is rebuilt by comparing branch heads.
- Memory: one sync at a time keeps usage bounded. Unusually large repositories may need a larger instance.
- Disk: sync needs temporary bundle space. Keep at least a few hundred MB free.
- Timeouts: long clones can exceed platform request timeouts. Sync runs in the background, not in the HTTP request.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Container exits immediately | `DATABASE_URL` is missing or the database is unreachable |
| 502 from the web app | `API_BASE_URL` points at the wrong host, or the API is down |
| WebAuthn fails in production | `RP_ID` and `RP_ORIGIN` mismatch, or the site is not HTTPS |
| Sync fails on `git` | Git is missing in the image. Use the provided Dockerfile. |
| Exports never run | Set `EXPORT_ENABLED=true`, `AGE_RECIPIENT`, and all five `B2_*` variables |
