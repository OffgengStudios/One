const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildPayload } = require("../intake-contract.js");

const signature = { strokes: [[[0, 0], [500, 180], [1000, 360]]] };

test("collector preserves full names, employment details, income range, and signature", () => {
  const payload = buildPayload(
    {
      firstName: " Synthetic ",
      otherNames: " Optional ",
      surname: " Person ",
      phone: "+233241234567",
      dateOfBirth: "1990-01-02",
      ghanaCard: "GHA-123456789-0",
      location: " Community ",
      employmentStatus: "Self-employed",
      employmentStatusOther: "",
      currentlyWorking: "",
      occupation: "Tailor",
      workSector: "Fashion, tailoring & textiles",
      workSectorOther: "",
      incomeRange: "501-700",
      workNearHome: "No",
      workLocation: "Adenta",
      signature: signature.strokes,
      website: "",
    },
    "NOTICE-1",
    "00000000-0000-4000-8000-000000000001",
  );

  assert.deepEqual(payload.basic, {
    first_name: "Synthetic",
    other_names: "Optional",
    surname: "Person",
  });
  assert.equal(payload.contact.phone_raw, "+233241234567");
  assert.equal(payload.demographics.date_of_birth, "1990-01-02");
  assert.deepEqual(payload.identity, {
    government_id_type: "GHANA_CARD",
    government_id: "GHA-123456789-0",
  });
  assert.deepEqual(payload.employment, {
    employment_status: "SELF_EMPLOYED",
    current_occupation: "Tailor",
    sector_code: "FASHION_TAILORING_TEXTILES",
    work_community: "Adenta",
  });
  assert.deepEqual(payload.supplemental, {
    employmentStatus: "Self-employed",
    workSector: "Fashion, tailoring & textiles",
    incomeRange: "501-700",
    workNearHome: "No",
  });
  assert.equal(payload.consent.notice_version, "NOTICE-1");
  assert.deepEqual(payload.consent.signature.strokes, signature.strokes);
  assert.equal(payload.reviewed, true);
  assert.equal(payload.website, "");
});

test("non-working conditional answers are retained without invented work details", () => {
  const payload = buildPayload(
    {
      firstName: "Ama",
      surname: "Mensah",
      phone: "+233241234567",
      dateOfBirth: "1990-01-02",
      ghanaCard: "GHA-123456789-0",
      location: "Madina",
      employmentStatus: "Other",
      employmentStatusOther: "Caregiver",
      currentlyWorking: "No",
      signature: signature.strokes,
    },
    "NOTICE-1",
    "00000000-0000-4000-8000-000000000002",
  );

  assert.deepEqual(payload.employment, { employment_status: "OTHER" });
  assert.deepEqual(payload.supplemental, {
    employmentStatus: "Other",
    currentlyWorking: "No",
    employmentStatusOther: "Caregiver",
  });
});

test("active form uses the HAPPY API and retains conditional fields and signature capture", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
  const build = fs.readFileSync(path.join(__dirname, "../build.mjs"), "utf8");
  assert.doesNotMatch(html + app, /script\.google\.com|type="password"/i);
  assert.match(app, /participant-intake\/config/);
  assert.match(app, /participant-intake`/);
  assert.match(app, /new FormData/);
  assert.match(html, /id="signature"/);
  assert.match(html, /id="currentlyWorking"/);
  assert.match(html, /id="workSectorOther"/);
  assert.match(html, /id="incomeRange"/);
  assert.match(html, /registration-config\.js/);
  assert.match(build, /"registration-config\.js"/);
});
