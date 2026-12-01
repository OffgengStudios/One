"use strict";

const config = REGISTRATION_CONFIG;
const contract = HappyCollectIntake;
const byId = (id) => document.getElementById(id);
const form = byId("registrationForm");
const baseFields = [
  "firstName",
  "surname",
  "phone",
  "dateOfBirth",
  "ghanaCard",
  "location",
  "employmentStatus",
];
const workFields = ["occupation", "workSector", "incomeRange", "workNearHome"];
const allNames = [
  ...baseFields,
  "otherNames",
  "employmentStatusOther",
  "currentlyWorking",
  ...workFields,
  "workSectorOther",
  "workLocation",
  "signature",
];
const fields = Object.fromEntries(
  allNames.map((name) => [name, byId(name)]),
);
const canvas = fields.signature;
const context = canvas.getContext("2d");
let strokes = [];
let activePointer = null;
let submitting = false;
let serviceReady = false;
let noticeVersion = "";
let requestId = crypto.randomUUID();
let lastAttemptFingerprint = "";

function getApiBase() {
  try {
    const api = new URL(window.HAPPY_CONFIG?.apiBaseUrl || "");
    const loopback = ["localhost", "127.0.0.1"].includes(api.hostname);
    if (
      api.username ||
      api.password ||
      api.pathname !== "/" ||
      api.search ||
      api.hash ||
      (api.protocol !== "https:" && !(api.protocol === "http:" && loopback))
    )
      return "";
    return api.origin;
  } catch {
    return "";
  }
}

const apiBase = getApiBase();
function populateSelect(id, options) {
  byId(id).replaceChildren(
    new Option("Select an option", ""),
    ...options.map((value) => new Option(value, value)),
  );
}

populateSelect("employmentStatus", config.employmentStatuses);
populateSelect("workSector", config.sectors);
populateSelect("incomeRange", config.incomeRanges);

function normalizePhone(value) {
  const cleaned = String(value || "").replace(/[\s()-]/g, "");
  if (/^0\d{9}$/.test(cleaned)) return "+233" + cleaned.slice(1);
  if (/^233\d{9}$/.test(cleaned)) return "+" + cleaned;
  return cleaned;
}

function formatPhone(value) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("233")) digits = "0" + digits.slice(3);
  digits = digits.slice(0, 10);
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)]
    .filter(Boolean)
    .join(" ");
}

function normalizeGhanaCard(value) {
  const compact = value.toUpperCase().replace(/[\s-]/g, "");
  const digits = (compact.startsWith("GHA") ? compact.slice(3) : compact)
    .replace(/\D/g, "")
    .slice(0, 10);
  if (!digits) return compact.startsWith("GHA") ? "GHA" : "";
  return "GHA-" + digits.slice(0, 9) + (digits.length > 9 ? "-" + digits.slice(9) : "");
}

function isWorking() {
  return (
    ["Employed", "Self-employed"].includes(fields.employmentStatus.value) ||
    (["Student", "Other"].includes(fields.employmentStatus.value) &&
      fields.currentlyWorking.value === "Yes")
  );
}

function requiredFields() {
  const names = [...baseFields];
  if (fields.employmentStatus.value === "Other")
    names.push("employmentStatusOther");
  if (["Student", "Other"].includes(fields.employmentStatus.value))
    names.push("currentlyWorking");
  if (isWorking()) {
    names.push(...workFields);
    if (fields.workSector.value === "Other") names.push("workSectorOther");
    if (fields.workNearHome.value === "No") names.push("workLocation");
  }
  return [...names, "signature"];
}

function setError(name, message) {
  const control = fields[name];
  if (control?.setAttribute) {
    control.setAttribute("aria-invalid", message ? "true" : "false");
    control.classList.toggle("input-error", Boolean(message));
  }
  const error = byId(name + "Error");
  if (error) error.textContent = message;
}

function fieldError(name) {
  if (name === "signature")
    return strokes.length
      ? ""
      : "Draw the participant's signature or mark before submitting.";
  const value = fields[name].value?.trim() || "";
  if (name === "firstName" || name === "surname")
    return value.length >= 1 && value.length <= 100
      ? ""
      : "Enter between 1 and 100 characters.";
  if (name === "otherNames")
    return value.length <= 100 ? "" : "Use no more than 100 characters.";
  if (name === "phone")
    return /^\+233\d{9}$/.test(normalizePhone(value))
      ? ""
      : "Enter a valid 10-digit Ghana phone number.";
  if (name === "ghanaCard")
    return /^GHA-\d{9}-\d$/.test(value)
      ? ""
      : "Enter a valid Ghana Card number: GHA-XXXXXXXXX-X.";
  if (name === "dateOfBirth") {
    const date = new Date(value + "T00:00:00Z");
    return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !isNaN(date) &&
      date.toISOString().slice(0, 10) === value &&
      value < new Date().toISOString().slice(0, 10)
      ? ""
      : "Select a valid date of birth in the past.";
  }
  if (name === "employmentStatus")
    return config.employmentStatuses.includes(value)
      ? ""
      : "Select employment status.";
  if (name === "workSector")
    return config.sectors.includes(value) ? "" : "Select a work sector.";
  if (name === "incomeRange")
    return config.incomeRanges.includes(value)
      ? ""
      : "Select a monthly salary / income range.";
  if (["workNearHome", "currentlyWorking"].includes(name))
    return ["Yes", "No"].includes(value) ? "" : "Select Yes or No.";
  return value.length >= 2 && value.length <= 120
    ? ""
    : "Enter between 2 and 120 characters.";
}

function updateProgress() {
  const names = requiredFields();
  const completed = names.filter((name) => !fieldError(name)).length;
  byId("progressText").textContent =
    `${completed} of ${names.length} fields completed`;
  byId("progressBar").style.width = `${(completed / names.length) * 100}%`;
}

function updateConditionalFields() {
  byId("employmentStatusOtherField").hidden =
    fields.employmentStatus.value !== "Other";
  byId("currentlyWorkingField").hidden = !["Student", "Other"].includes(
    fields.employmentStatus.value,
  );
  byId("workDetails").hidden = !isWorking();
  byId("workSectorOtherField").hidden = fields.workSector.value !== "Other";
  byId("workLocationField").hidden = fields.workNearHome.value !== "No";
  const required = requiredFields();
  allNames
    .filter((name) => name !== "signature")
    .forEach((name) => {
      fields[name].required = required.includes(name);
      fields[name].disabled =
        submitting || (name !== "otherNames" && !required.includes(name));
      if (!required.includes(name)) setError(name, "");
    });
  updateProgress();
}

function clearStatus() {
  byId("statusMessage").className = "status-message";
  byId("statusMessage").textContent = "";
}

function showError(message) {
  byId("statusMessage").className = "status-message error";
  byId("statusMessage").textContent = message;
}

function drawSignature() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.lineWidth = 4;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = "#172033";
  strokes.forEach((stroke) => {
    context.beginPath();
    context.moveTo(stroke[0][0], stroke[0][1]);
    if (stroke.length === 1)
      context.lineTo(stroke[0][0] + 0.1, stroke[0][1]);
    else stroke.slice(1).forEach(([x, y]) => context.lineTo(x, y));
    context.stroke();
  });
}

function clearSignature() {
  if (activePointer !== null && canvas.hasPointerCapture(activePointer))
    canvas.releasePointerCapture(activePointer);
  strokes = [];
  activePointer = null;
  drawSignature();
  setError("signature", "");
  updateProgress();
}

function point(event) {
  const box = canvas.getBoundingClientRect();
  return [
    Math.round(
      Math.max(0, Math.min(1000, ((event.clientX - box.left) / box.width) * 1000)),
    ),
    Math.round(
      Math.max(0, Math.min(360, ((event.clientY - box.top) / box.height) * 360)),
    ),
  ];
}

canvas.addEventListener("pointerdown", (event) => {
  if (
    submitting ||
    !event.isPrimary ||
    event.button !== 0 ||
    activePointer !== null
  )
    return;
  if (strokes.length >= 100) {
    setError("signature", "Clear the signature and sign again.");
    return;
  }
  event.preventDefault();
  activePointer = event.pointerId;
  canvas.setPointerCapture(event.pointerId);
  strokes.push([point(event)]);
  setError("signature", "");
  drawSignature();
  updateProgress();
});

canvas.addEventListener("pointermove", (event) => {
  if (event.pointerId !== activePointer) return;
  event.preventDefault();
  if (strokes.reduce((total, stroke) => total + stroke.length, 0) < 5000)
    strokes[strokes.length - 1].push(point(event));
  drawSignature();
});

["pointerup", "pointercancel", "lostpointercapture"].forEach((type) =>
  canvas.addEventListener(type, (event) => {
    if (event.pointerId === activePointer) activePointer = null;
  }),
);

byId("clearSignature").addEventListener("click", clearSignature);
form.addEventListener("input", (event) => {
  if (event.target.id === "phone")
    fields.phone.value = formatPhone(fields.phone.value);
  if (event.target.id === "ghanaCard")
    fields.ghanaCard.value = normalizeGhanaCard(fields.ghanaCard.value);
  if (["firstName", "otherNames", "surname"].includes(event.target.id)) {
    if (strokes.length) clearSignature();
    const name = [
      fields.firstName.value,
      fields.otherNames.value,
      fields.surname.value,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    byId("signerName").textContent =
      name || "Enter the participant's full name above";
  }
  if (allNames.includes(event.target.id)) setError(event.target.id, "");
  updateProgress();
});

form.addEventListener("change", (event) => {
  if (event.target.id === "employmentStatus")
    [
      "employmentStatusOther",
      "currentlyWorking",
      ...workFields,
      "workSectorOther",
      "workLocation",
    ].forEach((name) => {
      fields[name].value = "";
    });
  if (event.target.id === "currentlyWorking" && !isWorking())
    [...workFields, "workSectorOther", "workLocation"].forEach((name) => {
      fields[name].value = "";
    });
  if (event.target.id === "workSector" && fields.workSector.value !== "Other")
    fields.workSectorOther.value = "";
  if (event.target.id === "workNearHome" && fields.workNearHome.value !== "No")
    fields.workLocation.value = "";
  updateConditionalFields();
});

function setSubmitting(value) {
  submitting = value;
  form.querySelectorAll("input, select, button").forEach((field) => {
    field.disabled = value;
  });
  canvas.setAttribute("aria-disabled", String(value));
  byId("submitButtonText").textContent = value
    ? "Submitting…"
    : "Agree & Submit Registration";
  byId("submitSpinner").classList.toggle("visible", value);
  updateConditionalFields();
}

function resetForm() {
  form.reset();
  clearSignature();
  requestId = crypto.randomUUID();
  lastAttemptFingerprint = "";
  allNames.forEach((name) => setError(name, ""));
  byId("signerName").textContent = "Enter the participant's full name above";
  byId("fullConsent").open = false;
  updateConditionalFields();
}

byId("registerAnotherButton").addEventListener("click", () => {
  resetForm();
  byId("successCard").hidden = true;
  form.classList.remove("submitted");
  clearStatus();
  fields.firstName.focus();
});

const yesterday = new Date();
yesterday.setUTCDate(yesterday.getUTCDate() - 1);
fields.dateOfBirth.max = yesterday.toISOString().slice(0, 10);

async function loadConfiguration() {
  serviceReady = false;
  byId("submitButton").disabled = true;
  if (!apiBase) throw new Error("The registration service is not configured.");
  const response = await fetch(
    `${apiBase}/api/v1/participant-intake/config`,
    {
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
      credentials: "omit",
    },
  );
  if (!response.ok)
    throw new Error("The registration service is unavailable. Please try again.");
  const result = await response.json();
  if (
    result.source_system !== "UNIJAY_FASHION" ||
    !result.accepting_submissions ||
    typeof result.privacy_notice_version !== "string" ||
    typeof result.privacy_notice !== "string" ||
    !result.privacy_notice.trim()
  )
    throw new Error(
      "Registration is not accepting submissions. Please contact the program team.",
    );

  noticeVersion = result.privacy_notice_version;
  const notice = result.privacy_notice.trim();
  byId("consentNotice").textContent = notice;
  byId("consentSummary").textContent =
    notice.length > 220 ? `${notice.slice(0, 217)}...` : notice;
  byId("consentVersion").textContent = `Notice version: ${noticeVersion}`;
  byId("consentDeclaration").textContent = config.consentDeclaration;
  const privacyLink = byId("privacyLink");
  privacyLink.href = config.privacyUrl;
  serviceReady = true;
  byId("submitButton").disabled = false;
}

async function submitPayload(payload) {
  const body = new FormData();
  body.append("payload", JSON.stringify(payload));
  const response = await fetch(`${apiBase}/api/v1/participant-intake`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(60000),
    cache: "no-store",
    credentials: "omit",
  });
  let result = {};
  try {
    result = await response.json();
  } catch {
    result = {};
  }
  if (!response.ok) {
    if (result.code === "PRIVACY_NOTICE_REQUIRED") {
      const previousVersion = noticeVersion;
      await loadConfiguration();
      if (noticeVersion !== previousVersion) {
        clearSignature();
        byId("fullConsent").open = true;
        throw new Error(
          "The consent notice has changed. Review the current notice and sign again before submitting.",
        );
      }
    }
    if (result.code === "SUBMISSION_CONFLICT") {
      requestId = crypto.randomUUID();
      lastAttemptFingerprint = "";
      throw new Error(
        "The registration details changed during a retry. Please submit again.",
      );
    }
    if (response.status === 429)
      throw new Error("Too many attempts. Please wait a moment and try again.");
    throw new Error(
      result.code === "PRIVACY_NOTICE_REQUIRED"
        ? "Review the current consent notice before submitting."
        : "Unable to save the registration. Check the details and try again.",
    );
  }
  if (!result.receipt_id || result.status !== "RECEIVED")
    throw new Error(
      "The service did not confirm the registration. Your details and signature are still here; retry to check whether it was saved.",
    );
  return result.receipt_id;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting || form.classList.contains("submitted")) return;
  clearStatus();
  const names = requiredFields();
  names.forEach((name) => setError(name, fieldError(name)));
  const invalid = names.find((name) => fieldError(name));
  if (invalid) {
    fields[invalid].focus?.();
    return;
  }
  if (!serviceReady) {
    showError(
      "The registration service is unavailable. Your details are still here; please retry when the service is available.",
    );
    return;
  }

  const payloadFields = {
    firstName: fields.firstName.value.trim(),
    otherNames: fields.otherNames.value.trim(),
    surname: fields.surname.value.trim(),
    phone: normalizePhone(fields.phone.value),
    dateOfBirth: fields.dateOfBirth.value,
    ghanaCard: normalizeGhanaCard(fields.ghanaCard.value),
    location: fields.location.value.trim(),
    employmentStatus: fields.employmentStatus.value,
    employmentStatusOther: fields.employmentStatusOther.value.trim(),
    currentlyWorking: fields.currentlyWorking.value,
    occupation: fields.occupation.value.trim(),
    workSector: fields.workSector.value,
    workSectorOther: fields.workSectorOther.value.trim(),
    incomeRange: fields.incomeRange.value,
    workNearHome: fields.workNearHome.value,
    workLocation: fields.workLocation.value.trim(),
    signature: strokes,
  };
  const fingerprint = JSON.stringify([payloadFields, noticeVersion]);
  if (fingerprint !== lastAttemptFingerprint) {
    requestId = crypto.randomUUID();
    lastAttemptFingerprint = fingerprint;
  }
  const payload = contract.buildPayload(payloadFields, noticeVersion, requestId);

  setSubmitting(true);
  try {
    const receiptId = await submitPayload(payload);
    resetForm();
    form.classList.add("submitted");
    byId("successCard").hidden = false;
    byId("recordId").textContent = receiptId;
    byId("successCard").scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center",
    });
  } catch (error) {
    showError(
      error.name === "TimeoutError"
        ? "The request timed out. Your details and signature are still here. Retry to check whether it was saved."
        : error.message || "Unable to submit. Check your connection and try again.",
    );
  } finally {
    setSubmitting(false);
  }
});

updateConditionalFields();
loadConfiguration().catch((error) => showError(error.message));
