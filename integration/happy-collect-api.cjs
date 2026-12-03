// HAPPY-COLLECT against the real HAPPY API (the isolated synthetic browser API).
//
// happy-collect-browser.cjs checks the form's own behaviour against a stand-in API.
// This test builds the real form, submits it from desktop and mobile browsers to the
// real API, and confirms through staff endpoints that each person, their consent and
// the drawn signature were stored. It catches contract drift between the form and
// the API's intake rules (for example a newly required field).
//
// Needs: API_INTERNAL_URL (the isolated API from `python -m app.modules.iam.e2e start`)
// and HAPPY_E2E_PASSWORD. `pnpm verify` provides both.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const { chromium } = require(
  require.resolve("@playwright/test", {
    paths: [path.join(__dirname, "../HAPPY_PLATFORM_CODEX/apps/web")],
  }),
);

const api = process.env.API_INTERNAL_URL;
const password = process.env.HAPPY_E2E_PASSWORD;
if (!api || !password) {
  console.log("Skipped: set API_INTERNAL_URL and HAPPY_E2E_PASSWORD (pnpm verify does).");
  process.exit(0);
}
// The isolated API allows exactly this origin for public intake tests.
const port = Number(process.env.HAPPY_INTAKE_TEST_PORT || "8765");
const origin = `http://127.0.0.1:${port}`;
const output = path.join(__dirname, "../.local/happy-collect-api");
fs.mkdirSync(output, { recursive: true });

// Build into a temporary copy so the developer's HAPPY-COLLECT/dist is left alone.
const source = path.join(__dirname, "../HAPPY-COLLECT");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "happy-collect-"));
fs.cpSync(source, work, {
  recursive: true,
  filter: (item) => !/[\\/](dist|tests|node_modules)$/.test(item),
});
execFileSync(process.execPath, ["build.mjs"], {
  cwd: work,
  env: { ...process.env, HAPPY_API_BASE_URL: new URL(api).origin },
  stdio: "ignore",
});
const dist = path.join(work, "dist");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};
const server = http.createServer((req, res) => {
  const name = req.url === "/" ? "index.html" : req.url.split("?")[0].slice(1);
  const file = path.join(dist, path.normalize(name));
  if (!file.startsWith(dist) || !fs.existsSync(file)) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("Content-Type", types[path.extname(file)] ?? "application/octet-stream");
  fs.createReadStream(file).pipe(res);
});

async function staff(email) {
  const login = await fetch(api + "/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(login.status, 200, `staff sign-in for ${email}`);
  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  return async (route) => {
    const response = await fetch(api + "/api/v1" + route, { headers: { Cookie: cookie } });
    assert.equal(response.status, 200, `GET ${route}`);
    return response.json();
  };
}

const stamp = String(Date.now()).slice(-7);
const people = [
  {
    name: "desktop",
    viewport: { width: 1440, height: 1000 },
    surname: "ApiDesktop" + stamp,
    phone: "024" + stamp,
    card: `GHA-${stamp}11-1`,
  },
  {
    name: "mobile",
    viewport: { width: 390, height: 844 },
    surname: "ApiMobile" + stamp,
    phone: "055" + stamp,
    card: `GHA-${stamp}22-2`,
  },
];

(async () => {
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const installed = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : fs.existsSync(installed)
        ? { executablePath: installed }
        : {}),
  });
  try {
    for (const person of people) {
      const context = await browser.newContext({ viewport: person.viewport });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const statuses = [];
      page.on("response", (response) => {
        if (new URL(response.url()).pathname === "/api/v1/participant-intake")
          statuses.push(response.status());
      });
      await page.goto(origin + "/");
      await page.waitForFunction(() => !document.querySelector("#submitButton").disabled);
      await page.locator("#firstName").fill("Synthetic");
      await page.locator("#otherNames").fill("Contract");
      await page.locator("#surname").fill(person.surname);
      await page.locator("#phone").fill(person.phone);
      await page.locator("#dateOfBirth").fill("1998-03-04");
      await page.locator("#ghanaCard").fill(person.card);
      await page.locator("#location").fill("Synthetic community");
      if (person.name === "desktop") {
        await page.locator("#employmentStatus").selectOption("Self-employed");
        await page.locator("#occupation").fill("Tailor");
        await page.locator("#workSector").selectOption("Fashion, tailoring & textiles");
        await page.locator("#incomeRange").selectOption("501-700");
        await page.locator("#workNearHome").selectOption("No");
        await page.locator("#workLocation").fill("Adenta");
      } else {
        await page.locator("#employmentStatus").selectOption("Other");
        await page.locator("#employmentStatusOther").fill("Caregiver");
        await page.locator("#currentlyWorking").selectOption("No");
      }
      const signature = page.locator("#signature");
      await signature.scrollIntoViewIfNeeded();
      const box = await signature.boundingBox();
      await page.mouse.move(box.x + 10, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + 150, box.y + 50);
      await page.mouse.move(box.x + 280, box.y + 95);
      await page.mouse.up();
      await page.locator("#submitButton").click();
      // Settle on success or the form's error, then report what the API actually said.
      await Promise.race([
        page.locator("#successCard").waitFor({ state: "visible", timeout: 20000 }),
        page.locator("#statusMessage.error").waitFor({ timeout: 20000 }),
      ]);
      await page.screenshot({ path: path.join(output, `${person.name}.png`), fullPage: true });
      assert.deepEqual(
        statuses,
        [202],
        `${person.name}: the real API should accept the form; it answered ${statuses.join(", ") || "nothing"}`,
      );
      assert.ok(await page.locator("#successCard").isVisible(), "success screen shown");
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(work, { recursive: true, force: true });
  }

  const supply = await staff("supply@example.org");
  const admin = await staff("admin@example.org");
  const intakes = (await admin("/intake-operations")).items;
  for (const person of people) {
    const found = (await supply("/participants?q=" + encodeURIComponent(person.surname))).items;
    assert.equal(found.length, 1, `${person.name}: one participant created`);
    const participant = found[0];
    assert.equal(participant.source_system, "UNIJAY_FASHION");
    assert.ok(!participant.missing_fields.includes("ghana_card"), "Ghana Card stored");
    const consents = (await supply(`/participants/${participant.id}/consents`)).items;
    assert.ok(consents.some((consent) => consent.status === "ACTIVE"), "consent recorded");
    const intake = intakes.find((row) => row.participant_id === participant.id);
    assert.ok(intake, `${person.name}: intake evidence recorded`);
    const evidence = await admin(`/intake-operations/${intake.id}`);
    assert.equal(evidence.payload.consent.signature.strokes.length, 1, "signature stored");
    assert.equal(evidence.payload.basic.surname, person.surname);
  }
  console.log(
    "HAPPY-COLLECT real API: desktop and mobile submissions stored with consent and signature.",
  );
})().catch((error) => {
  console.error(error);
  server.close();
  process.exit(1);
});
