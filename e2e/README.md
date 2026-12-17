# Full-stack browser e2e (web site + admin console)

Playwright drives the real site (`pnpm build && pnpm start`) against a **local**
API and a **local** Postgres. Nothing is mocked: `page.route` is used only by the
safety guard, which aborts any request to a non-local host and fails the test
(production `apiyabai.tedo.vn` included). The suite cannot run on CI, which has
no API.

Findings: `docs/specs/e2e-full/findings-e2e-batch3-web.md`. A known failure is a
`knownFailure(...)` (`test.fail`) with a `// FINDING E3-WEB-n`, `// FINDING E3-CO-n` or `// KNOWN ...`
comment. `E2E_EXPOSE=1` drops the marker so the real failure is printed.

## Bring the stack up

Ports: Postgres 5439, API 4101, web 3101.

```sh
# 1. Postgres
docker run -d --name yabai-e2e-web-pg -e POSTGRES_USER=yabai -e POSTGRES_PASSWORD=yabai \
  -e POSTGRES_DB=yabai_nail -p 5439:5432 pgvector/pgvector:0.8.6-pg17-trixie

# 2. API (yabai-nail-platform checkout at the commit under test), CI-style secrets, no provider keys.
#    NODE_ENV must NOT be production: the local SMS adapter and the development OTP need it.
export NODE_ENV=test DATABASE_URL=postgres://yabai:yabai@localhost:5439/yabai_nail \
  JWT_SECRET=ci-only-jwt-secret-not-used-in-production \
  OUTBOX_ENCRYPTION_KEY=ci-only-outbox-key-not-used-in-production ADMIN_DEMO_PASSWORD=123456
pnpm install && pnpm db:migrate && pnpm db:seed && pnpm build
cd apps/api && API_PORT=4101 WEB_ORIGIN=http://localhost:3101 node dist/main.js

# 3. Web (this repo)
echo NEXT_PUBLIC_API_URL=http://localhost:4101/api/v1 > .env.local
pnpm install && pnpm build && pnpm start -p 3101

# 4. Suite (first time: pnpm exec playwright install chromium)
pnpm e2e:local
```

Overrides: `E2E_WEB_URL`, `E2E_API_URL`, `E2E_DATABASE_URL` (all must be localhost).

Payment history export (`admin-payment-history.spec.ts`): the API writes the file to object
storage. `E2E_EXPORT_STORAGE=s3` (default) expects a throwaway local S3 with no real credential,
e.g. `docker run -d --name yabai-e2e-minio -p 127.0.0.1:9451:9090 adobe/s3mock`, the bucket created
with `curl -X PUT http://localhost:9451/yabai-e2e-exports`, and the API started with
`OBJECT_STORAGE_ENDPOINT=http://localhost:9451 OBJECT_STORAGE_BUCKET=yabai-e2e-exports
OBJECT_STORAGE_FORCE_PATH_STYLE=true OBJECT_STORAGE_REGION=us-east-1 OBJECT_STORAGE_ACCESS_KEY_ID=local-dummy
OBJECT_STORAGE_SECRET_ACCESS_KEY=local-dummy MEDIA_STORAGE_DRIVER=local`. `E2E_EXPORT_STORAGE=none`
runs the storage-failure test instead, against an API started without `OBJECT_STORAGE_*`.
Batch 5 findings: `docs/specs/e2e-full/findings-e2e-batch5-web.md`.

## Teardown

Stop the API and web processes, then `docker rm -f yabai-e2e-web-pg`.

## How the suite seeds

As the platform audit suites do: SQL only for prerequisites the API has no door
for or that would be slow through it (a branch, technicians, shifts, a past
visit), real HTTP for every business command, and Postgres reads to assert the
state a UI action left. Each test builds its own branch, so tests do not see
each other's technicians or bookings; data from earlier runs stays and is
harmless. Logins: the seeded owner `0900000003` and manager `0900000002`, plus
accounts the tests create; all sign in with the local `ADMIN_DEMO_PASSWORD`.
Customers sign in through the phone-challenge door with the development OTP
`123456` (one fresh phone per login: 5 challenges per phone per hour).
`checkout-journey.spec.ts` books as the customer's mobile app does:
`support/app.ts` replays the app's requests, each naming the mobile file and
function it mirrors.
