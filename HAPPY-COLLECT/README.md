# HAPPY-COLLECT

Static participant intake form for the HAPPY public API. The form fetches the
current privacy notice and training-interest options from the API, then sends
submissions directly to `/api/v1/participant-intake`. It does not use Google
Apps Script or a spreadsheet.

## Build and test

Requires Node.js 22 or newer.

```powershell
npm test
$env:HAPPY_API_BASE_URL = "https://your-happy-api.example"
npm run build
```

The build requires an HTTPS API origin (loopback HTTP is allowed for local
testing) and writes a static site to `dist/`. Deploy `dist/` as the site output.
For Vercel, configure `HAPPY_API_BASE_URL` as a build environment variable; the
platform API must allow the deployed site origin in `API_CORS_ORIGINS`.

The API controls whether intake is open and supplies the privacy notice and
version. The form disables submission if configuration is missing, invalid, or
unavailable. No API credentials belong in this static frontend.

The original conditional employment questions, income bands, consent flow and
drawn signature are submitted with the participant profile. The API stores a
durable encrypted evidence copy with the intake receipt; access to that evidence
is restricted to authorized staff and audited by the platform.
