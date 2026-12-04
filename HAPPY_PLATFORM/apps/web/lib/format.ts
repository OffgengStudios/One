/** One way to show stored values to staff: codes become words, dates read
 * as dates, and empty values say so. Use these instead of printing raw
 * API values. */

import { time } from "./api";

/** Codes whose plain reading is not just the code in sentence case. */
const WORDS: Record<string, string> = {
  INTERNAL: "Entered in HAPPY",
  STAFF: "Staff",
  UNIJAY: "UNIJAY form",
  NOT_RECORDED: "Not recorded",
  NOT_ASSESSED: "Not assessed",
  STAFF_ASSISTED: "Staff assisted",
  SELF_REPORTED: "Self reported",
};

/** Abbreviations that stay in capitals inside a label. */
const ABBREVIATIONS = new Set([
  "CV",
  "GHS",
  "HR",
  "ID",
  "JD",
  "KPI",
  "MERL",
  "MOU",
  "NGO",
  "PWD",
  "SMS",
  "TVET",
]);

const CODE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T/;

/** "4 Dec 2026" for a calendar date (no time zone shift). */
export function day(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const [year, month, date] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

/** A stored code in plain words: "NOT_JOB_READY" -> "Not job ready". Short
 * codes (3 letters or fewer) and anything that is not a code are kept. */
export function words(value: string): string {
  if (WORDS[value]) return WORDS[value];
  // Lower-case keys such as "requests" or "impact_stories" read the same way;
  // hyphens stay ("follow-ups").
  if (/^[a-z][a-z0-9]*([_-][a-z0-9]+)*$/.test(value))
    return (value[0].toUpperCase() + value.slice(1)).replaceAll("_", " ");
  if (!CODE.test(value) || value.length <= 3) return value;
  return value
    .split("_")
    .map((part, index) =>
      ABBREVIATIONS.has(part)
        ? part
        : index === 0
          ? part[0] + part.slice(1).toLowerCase()
          : part.toLowerCase(),
    )
    .join(" ");
}

/** Any stored value as staff should read it. */
export function plain(value: unknown): string {
  if (value === null || value === undefined || value === "")
    return "Not recorded";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString("en-GB");
  if (Array.isArray(value))
    return value.length ? value.map(plain).join(", ") : "None";
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  if (DATE.test(text)) return day(text);
  if (DATE_TIME.test(text)) return time(text);
  return words(text);
}

/** A field key as a label: "next_action_due_at" -> "Next action due at". */
export function fieldLabel(key: string): string {
  const text = key
    .replace(/_raw$/, "")
    .replace(/_code$/, "")
    .replaceAll("_", " ")
    .trim();
  return text ? text[0].toUpperCase() + text.slice(1) : key;
}
