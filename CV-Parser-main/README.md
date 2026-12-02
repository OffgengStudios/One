# HAPPY CV parser

Private advisory parser used by the HAPPY platform. It extracts text and suggested
fields from PDF and DOCX CVs; staff approve suggestions before anything changes in
Supply.

- Service: `cv_system_output/happy_service.py` (FastAPI, bearer token in `HAPPY_PARSER_TOKEN`)
- Image: `cv_system_output/Dockerfile.happy`, dependencies in `requirements-happy.txt`
- Tests: `cv_system_output/tests/test_happy_service.py` and `tests-happy/test_contract.py`
  (the contract test also needs the HAPPY API package installed)

The earlier standalone CV system (web app, candidate database, WhatsApp and Google
Sheets integrations) was removed on 2026-12-02. See
`docs/LEGACY-DEPRECATION-REGISTER.md` at the repository root.
