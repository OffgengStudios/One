"use client";

import { FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { downloadGet, Me } from "@/lib/api";

/** Last complete month, e.g. "2026-11" during December 2026. */
function lastMonth() {
  const now = new Date();
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
}

/** The programme's monthly HAMIS DQA v2 workbook, ready to submit. */
export function DqaExport({ user }: { user: Me }) {
  const [month, setMonth] = useState(lastMonth);
  const [monthOnly, setMonthOnly] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [identity, setIdentity] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const canSensitive =
    user.permissions.includes("report:sensitive_export") &&
    user.permissions.includes("participant_sensitive:view");
  if (!user.permissions.includes("report:export")) return null;

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const query = new URLSearchParams({
        month,
        month_only: String(monthOnly),
        include_sensitive: String(sensitive),
        privacy_acknowledged: String(acknowledged),
        include_identity_numbers: String(sensitive && identity),
      });
      await downloadGet(`/reports/dqa/export?${query}`);
      setMessage(`DQA workbook for ${month} downloaded.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="dqa-heading"
      className="my-6 space-y-4 rounded-lg border border-border p-5"
    >
      <div>
        <h3 id="dqa-heading" className="font-semibold">
          Monthly HAMIS DQA workbook
        </h3>
        <p className="mt-1 text-sm text-muted">
          The programme’s DQA Tool v2 format: Participant Onboarding, Capacity
          Building and Employment, with the official headings and dropdown
          values. Employment lists confirmed placements and verified outcomes
          only.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="field-label">
          Month
          <input
            className="field w-auto"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            required
          />
        </label>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={monthOnly}
            onChange={(event) => setMonthOnly(event.target.checked)}
          />
          That month only (default: everything up to the month’s end)
        </label>
      </div>
      {canSensitive && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={sensitive}
              onChange={(event) => setSensitive(event.target.checked)}
            />
            Include sex, date of birth, age, refugee, disability and income
          </label>
          {sensitive && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={identity}
                  onChange={(event) => setIdentity(event.target.checked)}
                />
                Include full Ghana Card and Voter’s ID numbers
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                />
                I acknowledge this file contains sensitive participant data and
                will handle it securely.
              </label>
            </>
          )}
        </div>
      )}
      <button
        className="command primary"
        disabled={busy || !month || (sensitive && !acknowledged)}
        onClick={() => void download()}
      >
        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
        {busy ? "Preparing…" : "Download DQA workbook"}
      </button>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
