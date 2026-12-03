# Local development

Run the HAPPY platform on one Windows machine for development. Everything binds to
`127.0.0.1` and uses synthetic data only.

| Part | Folder | Local address |
| --- | --- | --- |
| Staff web app (Next.js) | `HAPPY_PLATFORM_CODEX/apps/web` | http://localhost:3000 |
| API (FastAPI) | `HAPPY_PLATFORM_CODEX/apps/api` | http://127.0.0.1:8000/api/v1/health/ready |
| Background worker | `HAPPY_PLATFORM_CODEX/apps/api` | — |
| Participant form | `HAPPY-COLLECT` | http://localhost:8080 (optional) |
| CV parser | `CV-Parser-main/cv_system_output` | http://127.0.0.1:8130 (optional) |
| PostgreSQL (project-local) | `HAPPY_PLATFORM_CODEX/.local/postgres` | 127.0.0.1:55432 |
| Object storage (SeaweedFS) | `HAPPY_PLATFORM_CODEX/.local/storage` | http://127.0.0.1:9000 |

## 1. Prerequisites (once)

- **Python 3.12 or newer**
- **Node.js 22**, plus pnpm through Corepack: `corepack enable`, then
  `corepack prepare pnpm@9.12.0 --activate`
- **PostgreSQL 16 or newer** binaries. The Windows installer from postgresql.org is
  fine. `pnpm db:local` finds it under `C:\Program Files\PostgreSQL` and runs a
  separate, project-local cluster, so the installer's own service is not used.

Docker Desktop is an alternative: `docker compose up -d` in `HAPPY_PLATFORM_CODEX`
starts PostgreSQL on port 5432 and SeaweedFS on port 9000. If you use it, skip the
`db:local` and `storage:*` commands and point `DATABASE_URL` at port 5432.

## 2. Install dependencies (once)

From `HAPPY_PLATFORM_CODEX`:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -e "apps/api[dev]"
pnpm install --frozen-lockfile
pnpm storage:install
```

`scripts/api.py` uses `.venv` automatically when it exists.

## 3. Create `HAPPY_PLATFORM_CODEX/.env` (once)

Copy `.env.example` to `.env`, then change these values:

```dotenv
APP_ENV=development
DATABASE_URL=postgresql+psycopg://happy:happy_dev_password@127.0.0.1:55432/happy
POSTGRES_PORT=55432
API_CORS_ORIGINS=["http://localhost:3000","http://localhost:8080"]
# Generate each key with:
# .\.venv\Scripts\python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
IDENTITY_ENCRYPTION_KEY=<generated key>
IDENTITY_LOOKUP_KEY=<second generated key>
# Development-only notice so the participant form accepts submissions.
SUPPLY_PRIVACY_NOTICE_VERSION=DEV-1
SUPPLY_PRIVACY_NOTICE_TEXT=Development notice. Use synthetic data only.
```

`.env` is ignored by git. Never put real credentials or participant data in it.

## 4. Start the services

Each time, from `HAPPY_PLATFORM_CODEX`:

```powershell
pnpm db:local          # start project-local PostgreSQL and create the app database
pnpm storage:local     # start SeaweedFS and create the private bucket
pnpm api:migrate       # apply database migrations
pnpm iam:bootstrap     # first run only: create the first administrator
```

Then run each of these in its own terminal:

```powershell
pnpm api:dev             # API with auto-reload on port 8000
pnpm background:worker   # durable background jobs
pnpm dev                 # staff web app on port 3000
```

Sign in at http://localhost:3000 with the administrator account.

For a throwaway local admin, run `pnpm iam:bootstrap --email admin@example.org --local`
instead. It generates a password and stores it in the git-ignored
`.local/iam/admin-credentials.json`.

### If ports 8000 or 3000 are taken

Another app (for example an old CV-Parser checkout) may already use them. Run on
other ports and update `.env` to match:

```powershell
pnpm api:dev --port 8100
pnpm dev -p 3100
```

```dotenv
API_CORS_ORIGINS=["http://localhost:3100","http://localhost:8080"]
NEXT_PUBLIC_API_BASE_URL=http://localhost:8100/api/v1
API_INTERNAL_URL=http://127.0.0.1:8100
```

The Claude desktop app's browser pane can start both through `.claude/launch.json`,
which uses ports 8100 and 3100.

## 5. Optional parts

**Participant form.** It is a static site that calls the API directly:

```powershell
cd ..\HAPPY-COLLECT
$env:HAPPY_API_BASE_URL = "http://127.0.0.1:8000"
node build.mjs
npx serve dist -l 8080
```

**CV parser.** Without it, CV suggestions stay unavailable. To run it:

```powershell
cd ..\CV-Parser-main\cv_system_output
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-happy.txt
$env:HAPPY_PARSER_TOKEN = "<32+ random characters>"
.\.venv\Scripts\python -m uvicorn happy_service:app --host 127.0.0.1 --port 8130
```

Then set `CV_PARSER_HOSTPORT=127.0.0.1:8130` and the same value as
`CV_PARSER_TOKEN` in `.env`.

**Virus scanner.** Without ClamAV, uploaded files stay in "scanning" and cannot be
downloaded or parsed. This is the intended fail-closed behaviour. To test uploads,
run `clamd` locally and set `FILE_SCAN_HOST=127.0.0.1`.

## 6. Stop

```powershell
pnpm storage:stop
pnpm db:local:stop
```

## Checks before committing

Platform (from `HAPPY_PLATFORM_CODEX`):

```powershell
pnpm verify      # full suite: lint, types, API and browser tests (needs DB and storage)
pnpm api:lint
pnpm api:type-check
```

`pnpm verify` also builds the participant form and submits it from desktop and
mobile browsers to the isolated test API (`integration/happy-collect-api.cjs`). The test
then checks, through staff endpoints, that each person, their consent and the drawn
signature were stored, so drift between the form and the API's intake rules fails the
build.

The form's own checks run separately (CI runs them as their own jobs). From the
repository root:

```powershell
cd HAPPY-COLLECT
node --check app.js
node --test tests/*.test.cjs
$env:HAPPY_API_BASE_URL = "https://happy-api.example.invalid"; node build.mjs
cd ..
$env:PLAYWRIGHT_CHANNEL = "msedge"; node integration/happy-collect-browser.cjs
```

`happy-collect-browser.cjs` exercises the form's own behaviour (conditional fields,
retry, unavailable notice) against a stand-in API; `happy-collect-api.cjs` covers the
real API contract.

For an optimized local build instead of dev servers, see
[LOCAL-PRODUCTION.md](LOCAL-PRODUCTION.md).
