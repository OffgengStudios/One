"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Phone, RefreshCw } from "lucide-react";
import { useState } from "react";
import { api, Me } from "@/lib/api";
import { StatusBadge, Tone, toneText } from "./ui/status-badge";

type Item = {
  kind: "START" | "FIRST_INCOME" | "FOLLOW_UP";
  title: string;
  due_date: string;
  days_overdue: number;
  placement_id: string;
  placement_code: string;
  follow_up_id: string | null;
  participant_name: string;
  participant_code: string;
  participant_phone: string | null;
  organization_name: string | null;
  owner_name: string | null;
};

const KIND: Record<Item["kind"], { label: string; tone: Tone }> = {
  START: { label: "Start", tone: "info" },
  FIRST_INCOME: { label: "First income", tone: "warning" },
  FOLLOW_UP: { label: "Follow-up", tone: "neutral" },
};

function dueText(days: number) {
  if (days > 1) return `${days} days overdue`;
  if (days === 1) return "1 day overdue";
  if (days === 0) return "Due today";
  return days === -1 ? "Due tomorrow" : `In ${-days} days`;
}

type Warning = {
  placement_id: string;
  placement_code: string;
  days_since_start: number;
  signals: { code: string; text: string; tone: Tone }[];
  next_follow_up_date: string | null;
  participant_name: string;
  participant_code: string;
  participant_phone: string | null;
  organization_name: string | null;
  owner_name: string | null;
};
type Warnings = {
  as_of: string;
  window_days: number;
  no_contact_days: number;
  check_in_type: string;
  items: Warning[];
};

const shortDay = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });

/** Placements in their first weeks with a reason for a supportive call. Rules
 * only: each badge says what was seen. Nothing here changes a placement. */
function EarlyWarning({
  user,
  mine,
  onOpen,
}: {
  user: Me;
  mine: boolean;
  onOpen: (placementId: string) => void;
}) {
  const client = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const query = useQuery({
    queryKey: ["placements", "early-warning", mine],
    queryFn: () =>
      api<Warnings>(`/placements/early-warning${mine ? "?mine=true" : ""}`),
  });
  const canSchedule = user.permissions.includes("follow_up:edit");
  const data = query.data;
  const schedule = async (row: Warning) => {
    if (!data) return;
    setError("");
    setBusy(row.placement_id);
    try {
      await api("/follow-ups", "POST", {
        placement_id: row.placement_id,
        follow_up_type: data.check_in_type,
        scheduled_for: data.as_of,
        owner_id: user.id,
      });
      await client.invalidateQueries({ queryKey: ["placements"] });
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "That did not work.",
      );
    } finally {
      setBusy("");
    }
  };
  if (query.isPending) return null;
  if (query.error)
    return (
      <p role="alert" className="mb-5 text-sm text-danger">
        {query.error.message}
      </p>
    );
  if (!data) return null;
  return (
    <section aria-label="Early warning" className="mb-7">
      <h3
        className={`border-b border-border pb-3 text-sm font-semibold ${
          data.items.length ? toneText.warning : ""
        }`}
      >
        Early warning
        <span className="ml-2 text-muted">{data.items.length}</span>
      </h3>
      <p className="mt-2 text-xs text-muted">
        Placements in their first {data.window_days} days with a reason to call:
        no contact for {data.no_contact_days} days, a failed call, late first
        pay, what the employer said, or what the last follow-up recorded.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {data.items.map((row) => (
        <div
          key={row.placement_id}
          className="data-row flex flex-wrap items-center justify-between gap-3"
        >
          <button
            className="min-w-[14rem] flex-1 text-left hover:text-primary"
            onClick={() => onOpen(row.placement_id)}
          >
            <span className="block text-sm font-medium">
              {row.participant_name}
              <span className="ml-2 text-xs font-normal text-muted">
                {row.participant_code} | day {row.days_since_start}
              </span>
            </span>
            <span className="mt-1 flex flex-wrap gap-1.5">
              {row.signals.map((signal) => (
                <StatusBadge key={signal.code} tone={signal.tone}>
                  {signal.text}
                </StatusBadge>
              ))}
            </span>
            <span className="mt-1 block text-xs text-muted">
              {row.organization_name ?? "Employer not recorded"} |{" "}
              {row.owner_name ?? "Unassigned"}
            </span>
          </button>
          <span className="flex flex-wrap items-center gap-3 text-xs">
            {row.participant_phone && (
              <a
                className="flex items-center gap-1 text-primary hover:underline"
                href={"tel:" + row.participant_phone}
                title={"Call " + row.participant_name}
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {row.participant_phone}
              </a>
            )}
            {row.next_follow_up_date ? (
              <span className="text-muted">
                Follow-up {shortDay(row.next_follow_up_date)}
              </span>
            ) : (
              canSchedule && (
                <button
                  className="command"
                  disabled={busy === row.placement_id}
                  onClick={() => void schedule(row)}
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  Schedule check-in
                </button>
              )
            )}
          </span>
        </div>
      ))}
      {data.items.length === 0 && (
        <p className="py-5 text-sm text-muted">No warnings right now</p>
      )}
    </section>
  );
}

/** The placement end in one list: late starts, first income and follow-ups. */
export function FollowThroughQueue({
  user,
  onOpen,
}: {
  user: Me;
  onOpen: (placementId: string) => void;
}) {
  const [mine, setMine] = useState(false);
  const [days, setDays] = useState("7");
  const query = useQuery({
    queryKey: ["placements", "follow-through", mine, days],
    queryFn: () =>
      api<{ items: Item[]; as_of: string }>(
        `/placements/follow-through?days=${days}${mine ? "&mine=true" : ""}`,
      ),
  });
  const items = query.data?.items ?? [];
  const groups: { name: string; tone: Tone; rows: Item[] }[] = [
    {
      name: "Overdue",
      tone: "danger",
      rows: items.filter((row) => row.days_overdue > 0),
    },
    {
      name: "Due today",
      tone: "warning",
      rows: items.filter((row) => row.days_overdue === 0),
    },
    {
      name: "Coming up",
      tone: "neutral",
      rows: items.filter((row) => row.days_overdue < 0),
    },
  ];
  const canSeeIncome = user.permissions.includes("first_income:view");
  const canSeeFollowUps = user.permissions.includes("follow_up:view");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Follow-through</h2>
          <p className="mt-1 text-sm text-muted">
            Late starts
            {canSeeIncome ? ", first income to verify" : ""}
            {canSeeFollowUps ? " and follow-ups" : ""}, soonest first.
          </p>
        </div>
        <button
          className="icon-button"
          title="Refresh"
          aria-label="Refresh"
          onClick={() => void query.refetch()}
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mine}
            onChange={(event) => setMine(event.target.checked)}
          />
          Assigned to me
        </label>
        <label className="flex items-center gap-2 text-sm">
          Show the next
          <select
            className="field w-auto"
            value={days}
            onChange={(event) => setDays(event.target.value)}
          >
            <option value="0">0 days (overdue and today)</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
          </select>
        </label>
      </div>
      {query.isPending && (
        <p role="status" className="py-6 text-sm text-muted">
          Loading follow-through...
        </p>
      )}
      {query.error && (
        <p role="alert" className="py-4 text-sm text-danger">
          {query.error.message}
        </p>
      )}
      <EarlyWarning user={user} mine={mine} onOpen={onOpen} />
      {query.isSuccess &&
        groups.map((group) => (
          <section key={group.name} aria-label={group.name} className="mb-7">
            <h3
              className={`border-b border-border pb-3 text-sm font-semibold ${
                group.rows.length && group.tone !== "neutral"
                  ? toneText[group.tone]
                  : ""
              }`}
            >
              {group.name}
              <span className="ml-2 text-muted">{group.rows.length}</span>
            </h3>
            {group.rows.map((row) => (
              <div
                key={row.kind + (row.follow_up_id ?? row.placement_id)}
                className="data-row flex flex-wrap items-center justify-between gap-3"
              >
                <button
                  className="min-w-[14rem] flex-1 text-left hover:text-primary"
                  onClick={() => onOpen(row.placement_id)}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={KIND[row.kind].tone}>
                      {KIND[row.kind].label}
                    </StatusBadge>
                    <span className="text-sm font-medium">{row.title}</span>
                  </span>
                  <span className="mt-1 block text-sm">
                    {row.participant_name}
                    <span className="ml-2 text-xs text-muted">
                      {row.participant_code}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    {row.organization_name ?? "Employer not recorded"} |{" "}
                    {row.owner_name ?? "Unassigned"}
                  </span>
                </button>
                <span className="flex flex-wrap items-center gap-3 text-xs">
                  {row.participant_phone && (
                    <a
                      className="flex items-center gap-1 text-primary hover:underline"
                      href={"tel:" + row.participant_phone}
                      title={"Call " + row.participant_name}
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {row.participant_phone}
                    </a>
                  )}
                  <span
                    className={
                      row.days_overdue > 0 ? toneText.danger : "text-muted"
                    }
                  >
                    {dueText(row.days_overdue)}
                  </span>
                </span>
              </div>
            ))}
            {group.rows.length === 0 && (
              <p className="py-5 text-sm text-muted">Nothing here</p>
            )}
          </section>
        ))}
      {canSeeFollowUps && items.some((row) => row.kind === "FOLLOW_UP") && (
        <p className="text-xs text-muted">
          Record follow-up results under M&amp;E, Follow-ups.
        </p>
      )}
    </>
  );
}
