# Legacy deprecation register

The approved operational collector is UNIJAY; Demand starts with authorized staff in HAPPY.

| Component | Current state | Replacement | Release dependency | Removal condition |
| --- | --- | --- | --- | --- |
| HAPPY-ONE/frontend | REMOVED 2026-12-02 | Separate UNIJAY static collector | UNIJAY contract, Supply integration and desktop/mobile tests passed locally | Staging/UAT acceptance and reference cleanup; preserve historical evidence |
| portal | REMOVED 2026-12-02 (included a compiled bundle naming the Apps Script backend) | Internal Demand workspace | Internal organization/contact/partnership/vacancy regression | No pending submissions or accepted migration requirement |
| integrations/hamis | RETAIN TEMPORARILY FOR MIGRATION; routes/worker disabled by default | Public participant intake | Historical source attribution retained | Explicit disposition of pending legacy events; no automatic historical import |
| integrations/employer_portal | RETAIN TEMPORARILY FOR MIGRATION; routes disabled by default; staff inbox removed | Internal Demand services | Internal Demand acceptance | Pending-submission disposition and shared encryption helper extraction |
| Public employer-intake API | SAFE TO DISABLE; absent from active OpenAPI and routes | Staff-authenticated Demand API | Active-architecture test | Legacy evidence retention decision |
| Google Apps Script UNIJAY backend | LEGACY; excluded from static build | HAPPY public intake | Local UNIJAY contract/integration acceptance | Staging/UAT and authorized retirement; existing source preserved |
| Google Sheet operational storage | LEGACY; no new collector writes | PostgreSQL domain records | No historical import is authorized | Retention and historical migration policy decision |
| Legacy CV Parser candidate management | REMOVED 2026-12-02 (main.py, api/, database/, auth.py, web frontend, render.yaml) | Supply | Existing isolated parser Dockerfile | Confirm no external deployment dependency |
| Legacy parser matching | REMOVED 2026-12-02 | HAPPY Matching | Approved-suggestion workflow | Existing consumer retirement |
| Legacy parser WhatsApp | REMOVED 2026-12-02 | None | No WhatsApp policy | Historical code retirement decision |
| Legacy parser Google Sheets sync | REMOVED 2026-12-02 | PostgreSQL | Parser isolated runtime contract | Existing consumer retirement |

ENABLE_LEGACY_INTEGRATIONS is false by default and forbidden in staging/production. It exists solely for development/test regression of retained adapters. HAPPY_BUILD_LEGACY_INTAKES=1 permits deliberate development/test builds only. The production manifests must exclude old static services. No domain capabilities or historical data are removed.

## Removal on 2026-12-02

The rows marked REMOVED were deleted from the repository, along with their build
scripts (`scripts/build-intake.mjs`), browser harnesses (`scripts/verify-intake.py`,
`integration/browser.cjs`, `integration/frontend.test.cjs`), the
`retained-legacy-contracts` CI job and the unused staff `employer-submission-workspace`
component. Historical source remains in version-control history.

The CV parser now contains only the HAPPY runtime: `happy_service.py`, `config.py`,
`logger.py`, `skills_taxonomy.py`, `parser/`, `classifier/`, `scripts/train_classifier.py`
and their tests.

Removing source does not stop deployed copies. Before marking retirement complete,
shut down any remaining legacy CV-Parser Render services, the Google Apps Script
backend, and any GitHub Pages deployment of the old portal.

`integrations/hamis` and `integrations/employer_portal` stay until pending legacy
submissions are dispositioned.
