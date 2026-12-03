"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  LoaderCircle,
  Mail,
  MapPin,
  NotebookPen,
  Phone,
  Save,
  Users,
} from "lucide-react";
import { useState } from "react";
import { all, api, ApiError, time } from "@/lib/api";
import { DemandRecord } from "@/lib/demand";
import { Dialog } from "./dialog";

export type InteractionType = "CALL" | "MEETING" | "VISIT" | "EMAIL" | "NOTE";
type Interaction = {
  id: string;
  interaction_type: InteractionType;
  occurred_at: string;
  summary: string;
  outcome: string | null;
  contact_name: string | null;
  created_by_name: string | null;
};

export const INTERACTION_TYPES: {
  value: InteractionType;
  label: string;
  icon: typeof Phone;
}[] = [
  { value: "CALL", label: "Call", icon: Phone },
  { value: "MEETING", label: "Meeting", icon: Users },
  { value: "VISIT", label: "Visit", icon: MapPin },
  { value: "EMAIL", label: "Email", icon: Mail },
  { value: "NOTE", label: "Note", icon: NotebookPen },
];
const OUTCOMES = [
  { value: "", label: "Not recorded" },
  { value: "POSITIVE", label: "Positive" },
  { value: "NEUTRAL", label: "Neutral" },
  { value: "NEGATIVE", label: "Negative" },
  { value: "NO_RESPONSE", label: "No response" },
];

// Ghana keeps UTC all year, so datetime-local values are UTC wall-clock times.
const localNow = () => new Date().toISOString().slice(0, 16);
const toApi = (value: string) => (value ? value + ":00Z" : null);

/** "today", "yesterday", "5 days ago", or a date for anything older than a month. */
export function sinceLabel(value: unknown): string {
  if (!value) return "Never contacted";
  const then = new Date(String(value));
  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000);
  if (days <= 0) return "Contacted today";
  if (days === 1) return "Contacted yesterday";
  if (days < 31) return `Contacted ${days} days ago`;
  return "Last contact " + time(String(value));
}

export function LogInteraction({
  organizationId,
  organizationName,
  canSeeContacts,
  onClose,
  onSaved,
}: {
  organizationId: string;
  organizationName: string;
  canSeeContacts: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [type, setType] = useState<InteractionType>("CALL");
  const [occurredAt, setOccurredAt] = useState(localNow);
  const [contactId, setContactId] = useState("");
  const [summary, setSummary] = useState("");
  const [outcome, setOutcome] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const contacts = useQuery({
    queryKey: ["demand", "contacts", organizationId],
    queryFn: () =>
      all<DemandRecord>(`/organizations/${organizationId}/contacts`),
    enabled: canSeeContacts,
  });
  const partnership = useQuery({
    queryKey: ["demand", "partnership", organizationId],
    queryFn: async () => {
      try {
        return await api<DemandRecord>(
          `/organizations/${organizationId}/partnership`,
        );
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 404) return null;
        throw failure;
      }
    },
  });
  const activeContacts = (contacts.data ?? []).filter(
    (row) => row.is_active !== false && !row.archived_at,
  );
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!summary.trim()) {
      setError("Write a short summary of what happened.");
      return;
    }
    if (nextDue && !nextAction.trim()) {
      setError("Add the next step for that due date.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api(`/organizations/${organizationId}/interactions`, "POST", {
        interaction_type: type,
        occurred_at: toApi(occurredAt),
        summary: summary.trim(),
        outcome: outcome || null,
        contact_id: contactId || null,
        ...(nextAction.trim()
          ? {
              next_action: nextAction.trim(),
              next_action_due_at: toApi(nextDue),
              partnership_version: partnership.data?.version,
            }
          : {}),
      });
      await onSaved();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not log activity.",
      );
      setSaving(false);
    }
  };
  return (
    <Dialog title="Log activity" placement="action" onClose={onClose}>
      <form className="space-y-5 p-5" onSubmit={(event) => void submit(event)}>
        <p className="text-sm text-muted">{organizationName}</p>
        <fieldset>
          <legend className="field-label mb-2">What happened?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {INTERACTION_TYPES.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                  type === value
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name="interaction-type"
                  aria-label={label}
                  className="sr-only"
                  checked={type === value}
                  disabled={saving}
                  onChange={() => setType(value)}
                />
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">
            When (Ghana time)
            <input
              className="field"
              type="datetime-local"
              value={occurredAt}
              max={localNow()}
              required
              disabled={saving}
              onChange={(event) => setOccurredAt(event.target.value)}
            />
          </label>
          {canSeeContacts && (
            <label className="field-label">
              With
              <select
                className="field"
                value={contactId}
                disabled={saving}
                onChange={(event) => setContactId(event.target.value)}
              >
                <option value="">No specific contact</option>
                {activeContacts.map((row) => (
                  <option key={row.id} value={row.id}>
                    {String(row.full_name)}
                    {row.job_title ? `, ${String(row.job_title)}` : ""}
                    {row.is_primary ? " (primary)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <label className="field-label">
          Summary
          <textarea
            className="field min-h-24"
            value={summary}
            maxLength={5000}
            required
            disabled={saving}
            placeholder="What was discussed or agreed?"
            onChange={(event) => setSummary(event.target.value)}
          />
        </label>
        <label className="field-label">
          Outcome
          <select
            className="field sm:max-w-xs"
            value={outcome}
            disabled={saving}
            onChange={(event) => setOutcome(event.target.value)}
          >
            {OUTCOMES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="rounded-md border border-border p-4">
          <legend className="px-1 text-sm font-semibold">Next step</legend>
          {partnership.isPending ? (
            <p className="text-sm text-muted">Loading partnership...</p>
          ) : partnership.data ? (
            <>
              {partnership.data.next_action ? (
                <p className="mb-3 text-xs text-muted">
                  Current: {String(partnership.data.next_action)}
                  {partnership.data.next_action_due_at
                    ? ` (due ${time(String(partnership.data.next_action_due_at))})`
                    : ""}
                  . Leave blank to keep it.
                </p>
              ) : (
                <p className="mb-3 text-xs text-muted">
                  No next step is set for this employer.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">
                  Next step
                  <input
                    className="field"
                    value={nextAction}
                    maxLength={500}
                    disabled={saving}
                    placeholder="e.g. Send shortlist"
                    onChange={(event) => setNextAction(event.target.value)}
                  />
                </label>
                <label className="field-label">
                  Due (Ghana time)
                  <input
                    className="field"
                    type="datetime-local"
                    value={nextDue}
                    disabled={saving}
                    onChange={(event) => setNextDue(event.target.value)}
                  />
                </label>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              Create a partnership for this employer to track next steps.
            </p>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="action-footer">
          <button
            type="button"
            className="command"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className="command primary" disabled={saving}>
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const outcomeTone: Record<string, string> = {
  POSITIVE: "bg-green-50 text-green-800",
  NEUTRAL: "bg-slate-100 text-slate-700",
  NEGATIVE: "bg-red-50 text-red-800",
  NO_RESPONSE: "bg-amber-50 text-amber-800",
};

export function InteractionTimeline({
  organizationId,
}: {
  organizationId: string;
}) {
  const query = useInfiniteQuery({
    queryKey: ["demand", "interactions", organizationId],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api<{ items: Interaction[]; next_cursor: string | null }>(
        `/organizations/${organizationId}/interactions?limit=25` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""),
      ),
    getNextPageParam: (last) => last.next_cursor,
  });
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  if (query.isPending)
    return <p className="py-6 text-sm text-muted">Loading activity...</p>;
  if (query.error)
    return (
      <p role="alert" className="py-4 text-sm text-red-700">
        {query.error.message}
      </p>
    );
  if (!rows.length)
    return (
      <p className="py-8 text-sm text-muted">
        No calls, meetings or visits logged yet.
      </p>
    );
  return (
    <>
      <ol className="relative ml-3 border-l border-border">
        {rows.map((row) => {
          const kind =
            INTERACTION_TYPES.find(
              (item) => item.value === row.interaction_type,
            ) ?? INTERACTION_TYPES[4];
          const Icon = kind.icon;
          return (
            <li key={row.id} className="mb-6 ml-6">
              <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {kind.label}
                {row.contact_name && (
                  <span className="font-normal text-muted">
                    with {row.contact_name}
                  </span>
                )}
                {row.outcome && (
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-normal ${outcomeTone[row.outcome] ?? ""}`}
                  >
                    {OUTCOMES.find((item) => item.value === row.outcome)?.label}
                  </span>
                )}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                {row.summary}
              </p>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                {time(row.occurred_at)}
                {row.created_by_name ? ` | ${row.created_by_name}` : ""}
              </p>
            </li>
          );
        })}
      </ol>
      {query.hasNextPage && (
        <button
          className="command"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading..." : "Load more"}
        </button>
      )}
    </>
  );
}
