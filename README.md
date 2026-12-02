# HAPPY project suite

HAPPY is a youth employment programme platform. Participants register through a
public form; programme staff manage Supply, Demand, Matching, Placement, Training,
Marketing, MERL and Reporting in an internal web app.

**Start here:** [local development](docs/LOCAL-DEVELOPMENT.md).

## Repository layout

| Folder | What it is |
| --- | --- |
| `HAPPY_PLATFORM_CODEX/` | The platform: FastAPI API and workers (`apps/api`), Next.js staff app (`apps/web`), shared packages, database migrations, Docker and deployment files. Its own pnpm workspace. |
| `HAPPY-COLLECT/` | Public participant registration form (static site, no sign-in). Sends submissions straight to the API. |
| `CV-Parser-main/` | Private CV parser service (`cv_system_output/happy_service.py`). Suggests fields from PDF/DOCX CVs; staff approve before anything changes. |
| `integration/` | Cross-project browser test for HAPPY-COLLECT. |
| `docs/` | Suite-level docs. Dated progress logs, audits and evidence are in `docs/archive/`. |
| `.github/workflows/ci.yml` | CI for all three projects. |
| `render-staging.yaml`, `render-production.yaml` | Render deployment blueprints. |

The platform's product specification is in
[`HAPPY_PLATFORM_CODEX/docs`](HAPPY_PLATFORM_CODEX/docs/README.md).

## Key documents

- [Local development](docs/LOCAL-DEVELOPMENT.md) and the [optimized local build](docs/LOCAL-PRODUCTION.md)
- [API and client contracts](docs/INTEGRATION-CONTRACTS.md)
- [Legacy deprecation register](docs/LEGACY-DEPRECATION-REGISTER.md), including what was removed on 2026-12-02
- [Staging on Render](docs/STAGING-RENDER.md) and [staging preparation](docs/UNIJAY-STAGING-PREPARATION.md)
- [Production launch package](docs/PRODUCTION-LAUNCH.md), [UAT](docs/HAPPY-UAT-ACCEPTANCE.md) and [operations acceptance](docs/HAPPY-OPERATIONS-ACCEPTANCE.md)

## Deployment blueprints

`render-staging.yaml` and `render-production.yaml` are the suite blueprints.
`HAPPY_PLATFORM_CODEX/render.yaml` is an older platform-only blueprint that deploys
the `development` branch with `APP_ENV=production`. Do not apply it until its
status is decided.

## Verification

```powershell
cd HAPPY_PLATFORM_CODEX
pnpm verify
```

CI runs the same checks plus the parser and HAPPY-COLLECT jobs.
