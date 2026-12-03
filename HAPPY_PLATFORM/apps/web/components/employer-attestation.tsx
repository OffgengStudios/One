"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Link2, Mail } from "lucide-react";
import { useState } from "react";
import { api, Me, time } from "@/lib/api";
import { Placement } from "@/lib/placement";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { StatusBadge, Tone } from "./ui/status-badge";

type Attestation = {
  id: string;
  state: "OPEN" | "ANSWERED" | "EXPIRED" | "REVOKED";
  requested_at: string;
  expires_at: string;
  responded_at: string | null;
  response: "RECEIVED" | "NOT_YET" | "LEFT" | null;
  received_date: string | null;
  approximate_amount: string | null;
  respondent_name: string | null;
  comment: string | null;
};
type Created = {
  token: string;
  attestation: Attestation;
  contact: { name: string; email: string | null; phone: string | null } | null;
};

const ANSWER: Record<string, { text: string; tone: Tone }> = {
  RECEIVED: { text: "First pay received", tone: "success" },
  NOT_YET: { text: "Not paid yet", tone: "warning" },
  LEFT: { text: "Participant has left", tone: "danger" },
};
const STATE: Record<Attestation["state"], { text: string; tone: Tone }> = {
  OPEN: { text: "Waiting for employer", tone: "info" },
  ANSWERED: { text: "Answered", tone: "success" },
  EXPIRED: { text: "Link expired", tone: "neutral" },
  REVOKED: { text: "Link cancelled", tone: "neutral" },
};
const day = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

/** Ask the employer to confirm first pay through a one-time link. The answer
 * is evidence for staff; it never confirms the placement by itself. */
export function EmployerAttestation({
  placement,
  user,
}: {
  placement: Placement;
  user: Me;
}) {
  const client = useQueryClient();
  const path = `/placements/${placement.id}/first-income/attestation`;
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const query = useQuery({
    queryKey: ["placements", placement.id, "attestation"],
    queryFn: () => api<{ attestation: Attestation | null }>(path),
  });
  const row = query.data?.attestation ?? null;
  const canAsk =
    user.permissions.includes("first_income:edit") &&
    placement.status === "AWAITING_FIRST_INCOME";
  if (!canAsk && !row) return null;

  const link = created
    ? `${window.location.origin}/attest/${created.token}`
    : "";
  const create = async () => {
    setError("");
    setCopied(false);
    try {
      const result = await api<Created>(path, "POST");
      setCreated(result);
      await client.invalidateQueries({
        queryKey: ["placements", placement.id, "attestation"],
      });
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "That did not work.",
      );
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Copy did not work. Select the link and copy it.");
    }
  };
  const mail =
    created?.contact?.email &&
    `mailto:${created.contact.email}?subject=${encodeURIComponent(
      `First pay for ${placement.participant_name}`,
    )}&body=${encodeURIComponent(
      `Dear ${created.contact.name},\n\nCould you confirm whether ${placement.participant_name} has received their first pay? It takes under a minute and needs no account:\n\n${link}\n\nThe link works once and expires on ${day(created.attestation.expires_at)}.\n\nThank you,\nHAPPY programme`,
    )}`;

  return (
    <section aria-label="Employer confirmation" className="mt-6">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">Employer confirmation</h3>
        {row && (
          <StatusBadge tone={STATE[row.state].tone}>
            {STATE[row.state].text}
          </StatusBadge>
        )}
      </div>
      {!row && (
        <p className="text-sm text-muted">
          Send the employer a one-time link asking whether first pay happened.
          They answer without an account. You still confirm first income
          yourself.
        </p>
      )}
      {row?.state === "ANSWERED" && row.response && (
        <div className="rounded-md border border-border p-4 text-sm">
          <StatusBadge tone={ANSWER[row.response].tone}>
            {ANSWER[row.response].text}
          </StatusBadge>
          <p className="mt-2">
            {row.respondent_name} answered on {day(row.responded_at)}
            {row.response === "RECEIVED" &&
              `: paid on ${day(row.received_date)}${
                row.approximate_amount
                  ? `, about GHS ${Number(row.approximate_amount).toLocaleString("en-GB")}`
                  : ""
              }`}
            .
          </p>
          {row.comment && (
            <p className="mt-1 text-muted">&ldquo;{row.comment}&rdquo;</p>
          )}
          <p className="mt-2 text-xs text-muted">
            Check this against what the participant says before you confirm
            income.
          </p>
        </div>
      )}
      {row?.state === "OPEN" && !created && (
        <p className="text-sm text-muted">
          Link created {time(row.requested_at)}. It expires on{" "}
          {day(row.expires_at)}. For security the link is only shown once; make
          a new one if it was lost.
        </p>
      )}
      {(row?.state === "EXPIRED" || row?.state === "REVOKED") && (
        <p className="text-sm text-muted">
          No answer was received. Make a new link to ask again.
        </p>
      )}
      {created && (
        <div className="mt-3 rounded-md border border-border p-4">
          <label className="text-xs text-muted" htmlFor="attestation-link">
            Employer link (shown once, expires{" "}
            {day(created.attestation.expires_at)})
          </label>
          <input
            id="attestation-link"
            className="field mt-1 w-full font-mono text-xs"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="command primary" onClick={() => void copy()}>
              <Copy className="h-4 w-4" />
              {copied ? "Copied" : "Copy link"}
            </button>
            {mail && (
              <a className="command" href={mail}>
                <Mail className="h-4 w-4" />
                Email {created.contact?.name}
              </a>
            )}
          </div>
          {copied && (
            <p role="status" className="mt-2 text-xs text-success">
              Link copied. Send it to the employer.
            </p>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {canAsk && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="command" onClick={() => void create()}>
            <Link2 className="h-4 w-4" />
            {row ? "New employer link" : "Create employer link"}
          </button>
          {row?.state === "OPEN" && (
            <button className="command" onClick={() => setCancelling(true)}>
              Cancel link
            </button>
          )}
        </div>
      )}
      {cancelling && (
        <ConfirmDialog
          title="Cancel employer link"
          confirmLabel="Cancel link"
          destructive
          onClose={() => setCancelling(false)}
          onConfirm={async () => {
            await api(path + "/revoke", "POST");
            setCancelling(false);
            setCreated(null);
            await client.invalidateQueries({
              queryKey: ["placements", placement.id, "attestation"],
            });
          }}
        >
          The employer will no longer be able to answer through this link.
        </ConfirmDialog>
      )}
    </section>
  );
}
